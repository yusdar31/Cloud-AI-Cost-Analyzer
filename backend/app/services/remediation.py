# Added by Antigravity - Auto Remediation Feature
import logging
from typing import Any
import boto3
from botocore.exceptions import ClientError
from app.models import Finding
from app.core.config import get_settings

from sqlalchemy import select
from app.models import AWSAccount
from app.core.crypto import decrypt_secret

logger = logging.getLogger(__name__)

class RemediationService:
    def __init__(self, db_session=None):
        self.settings = get_settings()
        self.db_session = db_session
        
        # Determine AWS credentials
        self.access_key = self.settings.aws_access_key_id
        self.secret_key = self.settings.aws_secret_access_key
        
        if self.db_session:
            active_acc = self.db_session.scalars(select(AWSAccount).where(AWSAccount.is_active == True).limit(1)).first()
            if active_acc:
                self.access_key = active_acc.access_key_id
                self.secret_key = decrypt_secret(active_acc.secret_access_key)

    def _get_client(self, service_name: str, region_name: str) -> Any:
        return boto3.client(
            service_name,
            aws_access_key_id=self.access_key,
            aws_secret_access_key=self.secret_key,
            region_name=region_name if region_name and region_name != "unknown" else self.settings.aws_region
        )

    def remediate(self, finding: Finding) -> str:
        """
        Executes the remediation action for the given finding in AWS.
        Returns a success message if successful. Raises Exception if it fails.
        """
        resource_type = finding.resource_type.lower()
        
        try:
            if "volume" in resource_type or "ebs" in resource_type:
                return self._remediate_ebs_volume(finding)
            elif "eip" in resource_type or "elastic ip" in resource_type or "address" in resource_type:
                return self._remediate_elastic_ip(finding)
            else:
                return self._remediate_with_ai(finding)
        except ClientError as e:
            logger.error(f"Failed to remediate finding {finding.id}: {e}")
            error_msg = e.response.get('Error', {}).get('Message', str(e))
            raise RuntimeError(f"AWS API Error: {error_msg}")

    def _remediate_ebs_volume(self, finding: Finding) -> str:
        client = self._get_client("ec2", finding.region)
        volume_id = finding.resource_id
        
        # Verify it's actually available/unattached before deleting as a safety measure
        volumes = client.describe_volumes(VolumeIds=[volume_id])
        if not volumes.get('Volumes'):
            raise ValueError(f"Volume {volume_id} not found in AWS.")
            
        vol_state = volumes['Volumes'][0]['State']
        if vol_state != 'available':
            raise ValueError(f"Volume {volume_id} is in state '{vol_state}', cannot safely delete unless it is 'available'.")
            
        client.delete_volume(VolumeId=volume_id)
        return f"Successfully deleted EBS Volume {volume_id}."

    def _remediate_elastic_ip(self, finding: Finding) -> str:
        client = self._get_client("ec2", finding.region)
        allocation_id = finding.resource_id
        
        if not allocation_id.startswith("eipalloc-"):
            raise ValueError(f"Invalid allocation ID for Elastic IP: {allocation_id}")
            
        client.release_address(AllocationId=allocation_id)
        return f"Successfully released Elastic IP {allocation_id}."

    def _remediate_with_ai(self, finding: Finding) -> str:
        from app.services.chat_service import ChatService
        import sys
        from io import StringIO
        
        chat_service = ChatService()
        logger.info(f"Generating Boto3 script using AI for finding {finding.id}...")
        
        script = chat_service.generate_boto3_script(finding)
        
        if not script or "Error:" in script:
            raise ValueError(f"AI failed to generate a valid remediation script: {script}")
            
        logger.info(f"Executing AI generated Boto3 script:\n{script}")
        
        # Capture stdout to return as success message
        old_stdout = sys.stdout
        redirected_output = sys.stdout = StringIO()
        
        try:
            # We must pass boto3 into the exec context
            exec_globals = {"boto3": boto3}
            exec_locals = {}
            exec(script, exec_globals, exec_locals)
            
            output = redirected_output.getvalue().strip()
            if not output:
                output = "Successfully executed AI generated script."
            return f"AI Auto-Fix Executed: {output}"
        except Exception as e:
            raise RuntimeError(f"Failed executing AI generated script: {str(e)}\n\nScript:\n{script}")
        finally:
            sys.stdout = old_stdout
