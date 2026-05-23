from __future__ import annotations

from collections import defaultdict
from datetime import UTC, date, datetime, timedelta
from typing import Any

import boto3
from botocore.config import Config as BotoConfig
from sqlalchemy import delete
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.models import CostSummary, Finding, ServiceCost
from app.services.demo_data import dashboard_seed


from sqlalchemy import select
from app.models import AWSAccount
from app.core.crypto import decrypt_secret

class AWSCollector:
    def __init__(self, settings: Settings, db_session: Session = None) -> None:
        self.settings = settings
        self.boto_config = BotoConfig(retries={"max_attempts": 3, "mode": "standard"})
        
        # Determine AWS credentials
        access_key = settings.aws_access_key_id
        secret_key = settings.aws_secret_access_key
        region = settings.aws_region
        
        if db_session:
            active_acc = db_session.scalars(select(AWSAccount).where(AWSAccount.is_active == True).limit(1)).first()
            if active_acc:
                access_key = active_acc.access_key_id
                secret_key = decrypt_secret(active_acc.secret_access_key)
                region = active_acc.region
        
        self.session_factory = boto3.session.Session(
            aws_access_key_id=access_key,
            aws_secret_access_key=secret_key,
            aws_session_token=settings.aws_session_token,
            region_name=region,
        )

    def collect(self, session: Session) -> dict:
        if self.settings.use_demo_data:
            return self._collect_demo(session)
        return self._collect_aws(session)

    def _collect_demo(self, session: Session) -> dict:
        dataset = dashboard_seed()
        latest_summary = dataset["summaries"][-1]
        persisted = session.query(CostSummary).filter(CostSummary.summary_date == latest_summary["summary_date"]).one_or_none()
        if persisted is None:
            persisted = CostSummary(**latest_summary)
            session.add(persisted)
        else:
            persisted.total_cost = latest_summary["total_cost"]
            persisted.forecast_cost = latest_summary["forecast_cost"]
        persisted.estimated_savings = sum(item["monthly_savings"] for item in dataset["findings"])
        session.flush()

        session.execute(delete(ServiceCost).where(ServiceCost.summary_id == persisted.id))
        for item in dataset["breakdown"]:
            session.add(ServiceCost(summary_id=persisted.id, **item))

        session.execute(delete(Finding))
        for finding in dataset["findings"]:
            session.add(Finding(**finding))

        session.commit()
        return {
            "summary_date": persisted.summary_date,
            "findings_detected": len(dataset["findings"]),
            "estimated_savings": float(persisted.estimated_savings),
            "source_mode": "demo",
        }

    def _collect_aws(self, session: Session) -> dict:
        ce = self.session_factory.client("ce", config=self.boto_config)
        s3 = self.session_factory.client("s3", config=self.boto_config)
        scan_regions = self._get_scan_regions()

        today = date.today()
        month_start = today.replace(day=1)

        cost_usage = ce.get_cost_and_usage(
            TimePeriod={"Start": month_start.isoformat(), "End": (today + timedelta(days=1)).isoformat()},
            Granularity="MONTHLY",
            Metrics=["UnblendedCost"],
            GroupBy=[{"Type": "DIMENSION", "Key": "SERVICE"}],
            Filter={"Dimensions": {"Key": "RECORD_TYPE", "Values": ["Usage"]}}
        )
        forecast = ce.get_cost_forecast(
            TimePeriod={"Start": today.isoformat(), "End": (today + timedelta(days=30)).isoformat()},
            Metric="UNBLENDED_COST",
            Granularity="MONTHLY",
            Filter={"Dimensions": {"Key": "RECORD_TYPE", "Values": ["Usage"]}}
        )

        total_cost = 0.0
        service_totals: dict[str, float] = defaultdict(float)
        for bucket in cost_usage["ResultsByTime"]:
            for group in bucket.get("Groups", []):
                amount = float(group["Metrics"]["UnblendedCost"]["Amount"])
                service_name = group["Keys"][0]
                total_cost += amount
                service_totals[service_name] += amount

        findings = []
        findings.extend(self._detect_s3_without_lifecycle(s3))
        for region in scan_regions:
            ec2 = self.session_factory.client("ec2", region_name=region, config=self.boto_config)
            cw = self.session_factory.client("cloudwatch", region_name=region, config=self.boto_config)
            rds = self.session_factory.client("rds", region_name=region, config=self.boto_config)
            elbv2 = self.session_factory.client("elbv2", region_name=region, config=self.boto_config)
            logs = self.session_factory.client("logs", region_name=region, config=self.boto_config)
            findings.extend(self._detect_idle_instances(ec2, cw, region))
            findings.extend(self._detect_unattached_volumes(ec2, region))
            findings.extend(self._detect_old_snapshots(ec2, region))
            findings.extend(self._detect_overprovisioned_rds(rds, cw, region))
            findings.extend(self._detect_nat_gateways(ec2, cw, region))
            findings.extend(self._detect_idle_load_balancers(elbv2, cw, region))
            findings.extend(self._detect_log_groups_without_retention(logs, region))

        persisted = session.query(CostSummary).filter(CostSummary.summary_date == today).one_or_none()
        if persisted is None:
            persisted = CostSummary(summary_date=today, total_cost=0, forecast_cost=0, estimated_savings=0)
            session.add(persisted)
        persisted.total_cost = round(total_cost, 2)
        persisted.forecast_cost = round(float(forecast["Total"]["Amount"]), 2)
        persisted.estimated_savings = round(sum(item["monthly_savings"] for item in findings), 2)
        session.flush()

        session.execute(delete(ServiceCost).where(ServiceCost.summary_id == persisted.id))
        for service_name, amount in sorted(service_totals.items(), key=lambda item: item[1], reverse=True):
            session.add(ServiceCost(summary_id=persisted.id, service_name=service_name, amount=round(amount, 2)))

        session.execute(delete(Finding))
        for finding in findings:
            session.add(Finding(**finding))

        session.commit()
        return {
            "summary_date": today,
            "findings_detected": len(findings),
            "estimated_savings": float(persisted.estimated_savings),
            "source_mode": "aws",
        }

    def _detect_idle_instances(self, ec2, cw, region: str) -> list[dict]:
        findings = []
        reservations = ec2.describe_instances(
            Filters=[{"Name": "instance-state-name", "Values": ["running"]}]
        )["Reservations"]
        end_time = datetime.now(UTC)
        start_time = end_time - timedelta(days=7)
        for reservation in reservations:
            for instance in reservation.get("Instances", []):
                instance_id = instance["InstanceId"]
                metrics = cw.get_metric_statistics(
                    Namespace="AWS/EC2",
                    MetricName="CPUUtilization",
                    Dimensions=[{"Name": "InstanceId", "Value": instance_id}],
                    StartTime=start_time,
                    EndTime=end_time,
                    Period=86400,
                    Statistics=["Average"],
                )
                datapoints = metrics.get("Datapoints", [])
                if datapoints and max(point["Average"] for point in datapoints) < 5:
                    resource_name = self._extract_name(instance.get("Tags"), instance_id)
                    findings.append(
                        {
                            "service_name": "Amazon EC2",
                            "resource_id": instance_id,
                            "resource_name": resource_name,
                            "resource_type": "EC2",
                            "region": region,
                            "severity": "HIGH",
                            "title": "Idle EC2 instance detected",
                            "monthly_savings": 35.0,
                            "description": "CPU utilization stayed below 5% over the last 7 days.",
                            "recommendation": "Stop, schedule, or right-size this instance.",
                            "status": "open",
                            "metadata_json": {"instance_type": instance["InstanceType"]},
                        }
                    )
        return findings

    def _detect_unattached_volumes(self, ec2, region: str) -> list[dict]:
        volumes = ec2.describe_volumes(Filters=[{"Name": "status", "Values": ["available"]}])["Volumes"]
        return [
            {
                "service_name": "Amazon EBS",
                "resource_id": volume["VolumeId"],
                "resource_name": self._extract_name(volume.get("Tags"), volume["VolumeId"]),
                "resource_type": "EBS",
                "region": region,
                "severity": "MEDIUM",
                "title": "Unattached EBS volume",
                "monthly_savings": round(volume["Size"] * 0.8, 2),
                "description": "The volume is not attached to any instance.",
                "recommendation": "Snapshot if needed, then delete to remove storage charges.",
                "status": "open",
                "metadata_json": {"size_gib": volume["Size"]},
            }
            for volume in volumes
        ]

    def _detect_old_snapshots(self, ec2, region: str) -> list[dict]:
        cutoff = datetime.now(UTC) - timedelta(days=90)
        snapshots = ec2.describe_snapshots(OwnerIds=["self"])["Snapshots"]
        findings = []
        for snapshot in snapshots:
            if snapshot["StartTime"] < cutoff:
                findings.append(
                    {
                        "service_name": "Amazon EBS Snapshot",
                        "resource_id": snapshot["SnapshotId"],
                        "resource_name": snapshot.get("Description") or snapshot["SnapshotId"],
                        "resource_type": "Snapshot",
                        "region": region,
                        "severity": "LOW",
                        "title": "Old snapshot retained beyond 90 days",
                        "monthly_savings": 10.0,
                        "description": "Snapshot retention exceeded the target window.",
                        "recommendation": "Review ownership and remove if no restore dependency remains.",
                        "status": "open",
                        "metadata_json": {"age_days": (datetime.now(UTC) - snapshot["StartTime"]).days},
                    }
                )
        return findings

    def _detect_s3_without_lifecycle(self, s3) -> list[dict]:
        findings = []
        buckets = s3.list_buckets().get("Buckets", [])
        for bucket in buckets:
            bucket_name = bucket["Name"]
            try:
                s3.get_bucket_lifecycle_configuration(Bucket=bucket_name)
            except Exception:
                findings.append(
                    {
                        "service_name": "Amazon S3",
                        "resource_id": bucket_name,
                        "resource_name": bucket_name,
                        "resource_type": "S3",
                        "region": self._resolve_bucket_region(s3, bucket_name),
                        "severity": "MEDIUM",
                        "title": "S3 bucket without lifecycle policy",
                        "monthly_savings": 12.0,
                        "description": "The bucket has no lifecycle configuration.",
                        "recommendation": "Move cold objects to lower-cost storage classes and expire stale data.",
                        "status": "open",
                        "metadata_json": {},
                    }
                )
        return findings

    def _detect_overprovisioned_rds(self, rds, cw, region: str) -> list[dict]:
        findings = []
        instances = rds.describe_db_instances()["DBInstances"]
        end_time = datetime.now(UTC)
        start_time = end_time - timedelta(days=7)
        for db_instance in instances:
            db_identifier = db_instance["DBInstanceIdentifier"]
            metrics = cw.get_metric_statistics(
                Namespace="AWS/RDS",
                MetricName="CPUUtilization",
                Dimensions=[{"Name": "DBInstanceIdentifier", "Value": db_identifier}],
                StartTime=start_time,
                EndTime=end_time,
                Period=86400,
                Statistics=["Average"],
            )
            datapoints = metrics.get("Datapoints", [])
            if datapoints and max(point["Average"] for point in datapoints) < 15:
                findings.append(
                    {
                        "service_name": "Amazon RDS",
                        "resource_id": db_identifier,
                        "resource_name": db_identifier,
                        "resource_type": "RDS",
                        "region": region,
                        "severity": "MEDIUM",
                        "title": "Potentially overprovisioned RDS instance",
                        "monthly_savings": 28.0,
                        "description": "Observed CPU utilization stayed below 15% over the last 7 days.",
                        "recommendation": "Review sizing, instance family, or dev/test schedules.",
                        "status": "open",
                        "metadata_json": {"instance_class": db_instance["DBInstanceClass"]},
                    }
                )
        return findings

    def _detect_nat_gateways(self, ec2, cw, region: str) -> list[dict]:
        findings = []
        nat_gateways = self._paginate(
            ec2,
            "describe_nat_gateways",
            "NatGateways",
            Filters=[{"Name": "state", "Values": ["available"]}],
        )
        end_time = datetime.now(UTC)
        start_time = end_time - timedelta(days=7)

        for nat_gateway in nat_gateways:
            nat_gateway_id = nat_gateway["NatGatewayId"]
            nat_name = self._extract_name(nat_gateway.get("Tags"), nat_gateway_id)
            datapoints = self._get_metric_datapoints(
                cw,
                namespace="AWS/NATGateway",
                metric_name="BytesOutToDestination",
                dimensions=[{"Name": "NatGatewayId", "Value": nat_gateway_id}],
                start_time=start_time,
                end_time=end_time,
                statistics=["Sum"],
            )
            total_bytes = sum(point.get("Sum", 0.0) for point in datapoints)
            total_gib = total_bytes / (1024 ** 3)

            if total_gib < 1:
                findings.append(
                    {
                        "service_name": "AWS Data Transfer",
                        "resource_id": nat_gateway_id,
                        "resource_name": nat_name,
                        "resource_type": "NATGateway",
                        "region": region,
                        "severity": "HIGH",
                        "title": "Low-utilization NAT Gateway",
                        "monthly_savings": 32.4,
                        "description": "The NAT Gateway transferred less than 1 GiB over the last 7 days.",
                        "recommendation": "Review whether it can be removed, consolidated, or replaced with VPC endpoints.",
                        "status": "open",
                        "metadata_json": {"traffic_gib_7d": round(total_gib, 2)},
                    }
                )
            elif total_gib >= 10:
                estimated_processing_cost = round(total_gib * 0.045 * 4.3, 2)
                findings.append(
                    {
                        "service_name": "AWS Data Transfer",
                        "resource_id": nat_gateway_id,
                        "resource_name": nat_name,
                        "resource_type": "NATGateway",
                        "region": region,
                        "severity": "HIGH" if total_gib >= 100 else "MEDIUM",
                        "title": "NAT Gateway data processing review",
                        "monthly_savings": max(18.0, estimated_processing_cost),
                        "description": "The NAT Gateway processed notable outbound traffic over the last 7 days.",
                        "recommendation": "Review private connectivity patterns and shift traffic to lower-cost paths where possible.",
                        "status": "open",
                        "metadata_json": {"traffic_gib_7d": round(total_gib, 2)},
                    }
                )

        return findings

    def _detect_idle_load_balancers(self, elbv2, cw, region: str) -> list[dict]:
        findings = []
        load_balancers = self._paginate(elbv2, "describe_load_balancers", "LoadBalancers")
        end_time = datetime.now(UTC)
        start_time = end_time - timedelta(days=7)

        for load_balancer in load_balancers:
            lb_type = load_balancer["Type"]
            lb_name = load_balancer["LoadBalancerName"]
            lb_arn = load_balancer["LoadBalancerArn"]
            lb_dimension = lb_arn.split("loadbalancer/")[-1]
            metric_name = "RequestCount"
            namespace = "AWS/ApplicationELB"
            if lb_type == "network":
                namespace = "AWS/NetworkELB"
                metric_name = "ActiveFlowCount"
            elif lb_type == "gateway":
                namespace = "AWS/GatewayELB"
                metric_name = "ProcessedBytes"

            datapoints = self._get_metric_datapoints(
                cw,
                namespace=namespace,
                metric_name=metric_name,
                dimensions=[{"Name": "LoadBalancer", "Value": lb_dimension}],
                start_time=start_time,
                end_time=end_time,
                statistics=["Sum"],
            )

            if datapoints and max(point.get("Sum", 0.0) for point in datapoints) <= 0:
                findings.append(
                    {
                        "service_name": "Amazon Elastic Load Balancing",
                        "resource_id": lb_arn,
                        "resource_name": lb_name,
                        "resource_type": "LoadBalancer",
                        "region": region,
                        "severity": "MEDIUM",
                        "title": "Idle Load Balancer",
                        "monthly_savings": 18.0,
                        "description": f"The {lb_type} load balancer showed no meaningful traffic over the last 7 days.",
                        "recommendation": "Confirm it is still needed, then remove or consolidate to reduce hourly charges.",
                        "status": "open",
                        "metadata_json": {"load_balancer_type": lb_type, "metric": metric_name},
                    }
                )

        return findings

    def _detect_log_groups_without_retention(self, logs, region: str) -> list[dict]:
        findings = []
        log_groups = self._paginate(logs, "describe_log_groups", "logGroups")
        for log_group in log_groups:
            if "retentionInDays" not in log_group:
                name = log_group["logGroupName"]
                stored_bytes = int(log_group.get("storedBytes", 0))
                estimated_savings = 8.0 if stored_bytes > 0 else 3.0
                findings.append(
                    {
                        "service_name": "AmazonCloudWatch",
                        "resource_id": name,
                        "resource_name": name,
                        "resource_type": "CloudWatchLogs",
                        "region": region,
                        "severity": "LOW" if stored_bytes == 0 else "MEDIUM",
                        "title": "CloudWatch log group without retention policy",
                        "monthly_savings": estimated_savings,
                        "description": "The log group retains data indefinitely because no retention period is configured.",
                        "recommendation": "Set a retention policy that matches operational and compliance needs.",
                        "status": "open",
                        "metadata_json": {"stored_bytes": stored_bytes},
                    }
                )
        return findings

    def _get_scan_regions(self) -> list[str]:
        if self.settings.aws_regions:
            return [
                region.strip()
                for region in self.settings.aws_regions.split(",")
                if region.strip()
            ]

        if not self.settings.aws_include_all_regions:
            return [self.settings.aws_region]

        ec2 = self.session_factory.client("ec2", region_name=self.settings.aws_region, config=self.boto_config)
        response = ec2.describe_regions(AllRegions=False)
        regions = sorted(
            {
                region["RegionName"]
                for region in response.get("Regions", [])
                if region.get("RegionName")
            }
        )
        return regions or [self.settings.aws_region]

    def _get_metric_datapoints(
        self,
        cloudwatch,
        *,
        namespace: str,
        metric_name: str,
        dimensions: list[dict[str, str]],
        start_time: datetime,
        end_time: datetime,
        statistics: list[str],
    ) -> list[dict[str, Any]]:
        response = cloudwatch.get_metric_statistics(
            Namespace=namespace,
            MetricName=metric_name,
            Dimensions=dimensions,
            StartTime=start_time,
            EndTime=end_time,
            Period=86400,
            Statistics=statistics,
        )
        return response.get("Datapoints", [])

    @staticmethod
    def _paginate(client, operation_name: str, result_key: str, **kwargs) -> list[dict[str, Any]]:
        paginator = client.get_paginator(operation_name)
        items: list[dict[str, Any]] = []
        for page in paginator.paginate(**kwargs):
            items.extend(page.get(result_key, []))
        return items

    @staticmethod
    def _extract_name(tags: list[dict] | None, fallback: str) -> str:
        if not tags:
            return fallback
        for tag in tags:
            if tag.get("Key") == "Name" and tag.get("Value"):
                return tag["Value"]
        return fallback

    @staticmethod
    def _resolve_bucket_region(s3, bucket_name: str) -> str:
        try:
            location = s3.get_bucket_location(Bucket=bucket_name).get("LocationConstraint")
            return location or "us-east-1"
        except Exception:
            return "global"
