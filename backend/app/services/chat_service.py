import logging
import re
from typing import List

import httpx

from app.models import CostSummary, Finding
from app.schemas import ChatMessage, ChatRole
from app.core.config import get_settings

logger = logging.getLogger(__name__)

IMAGE_REFERENCE_PATTERN = re.compile(
    r"(!\[[^\]]*\]\([^\)]+\))|([\w\-. ]+\.(png|jpg|jpeg|gif|webp|bmp|svg))",
    re.IGNORECASE,
)

class ChatService:
    def __init__(self):
        self.settings = get_settings()

    @staticmethod
    def _responses_content_type(role: str) -> str:
        return "output_text" if role == ChatRole.ASSISTANT.value else "input_text"

    def _resolve_endpoint(self) -> tuple[str, str]:
        base_url = self.settings.openai_api_base.rstrip("/")
        if base_url.endswith("/responses"):
            return base_url, "responses"
        if base_url.endswith("/chat/completions"):
            return base_url, "chat_completions"
        # Default to standard OpenAI chat completions endpoint
        return f"{base_url}/chat/completions", "chat_completions"

    @staticmethod
    def _contains_image_reference(text: str) -> bool:
        return bool(IMAGE_REFERENCE_PATTERN.search(text))

    def generate_chat_response(self, summary: CostSummary, findings: List[Finding], user_messages: List[ChatMessage]) -> str:
        if not self.settings.openai_api_key:
            return "I'm sorry, my AI backend is not configured (missing OPENAI_API_KEY)."

        endpoint, api_style = self._resolve_endpoint()

        if user_messages and self._contains_image_reference(user_messages[-1].content):
            return "This chatbot only supports text input. Please remove image or file references such as PNG/JPG attachments and send the text you want me to analyze."

        system_content = (
            "You are a helpful and professional AWS FinOps AI assistant. "
            "You help users understand their AWS billing, analyze costs, and provide optimization advice. "
            f"Here is the user's latest cost snapshot:\n"
            f"- Current Spend: ${float(summary.total_cost):.2f}\n"
            f"- Forecasted Spend: ${float(summary.forecast_cost):.2f}\n"
            f"- Estimated Potential Savings: ${float(summary.estimated_savings):.2f}\n\n"
        )
        
        if findings:
            system_content += "Current Optimization Findings:\n"
            for f in findings:
                system_content += f"- {f.title} on {f.resource_name or f.resource_id} ({f.service_name}). Savings: ${float(f.monthly_savings):.2f}/mo. Status: {f.status}\n"
        else:
            system_content += "There are no active optimization findings at the moment.\n"

        system_content += "\nAnswer the user's questions concisely based on this context. If they ask about something unrelated to AWS or FinOps, kindly pivot back to cloud cost optimization."

        messages_payload = [{"role": "system", "content": system_content}]
        for msg in user_messages:
            if self._contains_image_reference(msg.content):
                continue
            messages_payload.append({"role": msg.role.value, "content": msg.content})

        if api_style == "responses":
            payload = {
                "model": self.settings.openai_model,
                "input": [
                    {
                        "role": message["role"],
                        "content": [
                            {
                                "type": self._responses_content_type(message["role"]),
                                "text": message["content"],
                            }
                        ],
                    }
                    for message in messages_payload
                ],
            }
        else:
            payload = {
                "model": self.settings.openai_model,
                "messages": messages_payload,
                "temperature": 0.7,
                "max_tokens": 800,
            }

        try:
            response = httpx.post(
                endpoint,
                headers={
                    "Authorization": f"Bearer {self.settings.openai_api_key}",
                    "Content-Type": "application/json",
                },
                json=payload,
                timeout=45.0,
            )
            response.raise_for_status()
            data = response.json()

            if api_style == "responses":
                return data.get("output_text") or "I could not generate a response."

            return data["choices"][0]["message"]["content"]
        except httpx.HTTPError as e:
            logger.error(f"Chat API Error: {e}")
            if hasattr(e, 'response') and e.response is not None:
                logger.error(f"Response content: {e.response.text}")
                if "does not support image input" in e.response.text.lower():
                    return "This chatbot only supports text input. Please remove any image attachment references and send text only."
            return f"I encountered an error connecting to my AI backend: {str(e)}"
        except Exception as e:
            logger.error(f"Unexpected Chat Error: {e}")
            return f"I encountered an unexpected error: {str(e)}"

    def generate_remediation_script(self, finding: Finding, script_type: str = "cli") -> str:
        if not self.settings.openai_api_key:
            return "Error: OPENAI_API_KEY is not configured."

        endpoint, api_style = self._resolve_endpoint()

        if script_type == "terraform":
            prompt = (
                f"You are an expert AWS DevOps and FinOps engineer. "
                f"Write a Terraform script to fix the following cost optimization issue: {finding.title}. "
                f"The resource type is {finding.resource_type}, ID is {finding.resource_id}, and it's located in {finding.region}. "
                f"Provide ONLY the raw Terraform code block. Do not provide any conversational text."
            )
        else:
            prompt = (
                f"You are an expert AWS DevOps and FinOps engineer. "
                f"Write an AWS CLI script (bash) to fix the following cost optimization issue: {finding.title}. "
                f"The resource type is {finding.resource_type}, ID is {finding.resource_id}, and it's located in {finding.region}. "
                f"Provide ONLY the raw bash code block. Do not provide any conversational text."
            )

        messages_payload = [{"role": "user", "content": prompt}]

        if api_style == "responses":
            payload = {
                "model": self.settings.openai_model,
                "input": [
                    {
                        "role": "user",
                        "content": [
                            {
                                "type": "input_text",
                                "text": prompt,
                            }
                        ],
                    }
                ],
            }
        else:
            payload = {
                "model": self.settings.openai_model,
                "messages": messages_payload,
                "temperature": 0.2,
                "max_tokens": 800,
            }

        try:
            response = httpx.post(
                endpoint,
                headers={
                    "Authorization": f"Bearer {self.settings.openai_api_key}",
                    "Content-Type": "application/json",
                },
                json=payload,
                timeout=30.0,
            )
            response.raise_for_status()
            data = response.json()

            if api_style == "responses":
                return data.get("output_text") or "Error generating script."

            return data["choices"][0]["message"]["content"]
        except Exception as e:
            logger.error(f"Script Generation Error: {e}")
            return f"Error generating script: {str(e)}"

    def generate_boto3_script(self, finding: Finding) -> str:
        if not self.settings.openai_api_key:
            raise ValueError("OPENAI_API_KEY is not configured.")

        endpoint, api_style = self._resolve_endpoint()

        prompt = (
            f"You are an expert AWS DevOps engineer. "
            f"Write a Python 3 script using `boto3` to fix the following cost optimization issue: {finding.title}. "
            f"The resource type is {finding.resource_type}, ID is {finding.resource_id}, and it's located in {finding.region}. "
            f"Assume `import boto3` is already done. Assume the client is authenticated automatically. "
            f"Use `client = boto3.client('service_name', region_name='{finding.region}')` to initialize the client. "
            f"Write ONLY the raw python code to fix the issue. Print a success message at the end. "
            f"Do not include any markdown formatting, do not include ```python, do not explain anything. Just pure valid python code."
        )

        messages_payload = [{"role": "user", "content": prompt}]

        if api_style == "responses":
            payload = {
                "model": self.settings.openai_model,
                "input": [{"role": "user", "content": [{"type": "input_text", "text": prompt}]}],
            }
        else:
            payload = {
                "model": self.settings.openai_model,
                "messages": messages_payload,
                "temperature": 0.1,
                "max_tokens": 800,
            }

        response = httpx.post(
            endpoint,
            headers={
                "Authorization": f"Bearer {self.settings.openai_api_key}",
                "Content-Type": "application/json",
            },
            json=payload,
            timeout=30.0,
        )
        response.raise_for_status()
        data = response.json()

        if api_style == "responses":
            content = data.get("output_text") or ""
        else:
            content = data["choices"][0]["message"]["content"]
            
        # Clean up any potential markdown the AI might have still included
        content = content.strip()
        if content.startswith("```python"):
            content = content[9:]
        if content.startswith("```"):
            content = content[3:]
        if content.endswith("```"):
            content = content[:-3]
            
        return content.strip()
