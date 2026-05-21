from __future__ import annotations

from datetime import datetime

import httpx

from app.models import CostSummary, Finding, Report


def build_rule_based_summary(summary: CostSummary, findings: list[Finding]) -> str:
    if not findings:
        return (
            f"AWS spend is tracking at ${float(summary.total_cost):.2f} for the current month "
            f"with a forecast of ${float(summary.forecast_cost):.2f}. No optimization findings are open right now."
        )

    top = findings[0]
    return (
        f"Current AWS spend is ${float(summary.total_cost):.2f} with a month-end forecast of "
        f"${float(summary.forecast_cost):.2f}. The strongest optimization opportunity is {top.title.lower()} "
        f"on {top.resource_name or top.resource_id} in {top.region}, worth about ${float(top.monthly_savings):.2f}/month. "
        f"Across {len(findings)} findings, the platform estimates ${float(summary.estimated_savings):.2f}/month in savings."
    )


def build_report_markdown(summary: CostSummary, findings: list[Finding], ai_summary: str) -> str:
    lines = [
        "# AWS Daily Cost Optimization Report",
        "",
        f"- Current Month Spend: ${float(summary.total_cost):.2f}",
        f"- Forecast End of Month: ${float(summary.forecast_cost):.2f}",
        f"- Potential Savings: ${float(summary.estimated_savings):.2f}/month",
        "",
        "## AI Summary",
        ai_summary,
        "",
        "## Findings",
    ]

    for finding in findings:
        lines.append(
            f"- [{finding.severity}] {finding.title} on `{finding.resource_name or finding.resource_id}` "
            f"({finding.service_name}, {finding.region}) -> save ${float(finding.monthly_savings):.2f}"
        )
    return "\n".join(lines)


class RecommendationService:
    def __init__(self, api_key: str | None, model: str) -> None:
        self.api_key = api_key
        self.model = model

    def generate(self, summary: CostSummary, findings: list[Finding], prompt_template: str) -> tuple[str, str]:
        fallback = build_rule_based_summary(summary, findings)
        if not self.api_key:
            return fallback, build_report_markdown(summary, findings, fallback)

        payload = {
            "model": self.model,
            "input": [
                {
                    "role": "system",
                    "content": [{"type": "input_text", "text": prompt_template}],
                },
                {
                    "role": "user",
                    "content": [
                        {
                            "type": "input_text",
                            "text": (
                                f"Current spend: ${float(summary.total_cost):.2f}\n"
                                f"Forecast: ${float(summary.forecast_cost):.2f}\n"
                                f"Potential savings: ${float(summary.estimated_savings):.2f}\n"
                                f"Findings: {[self._serialize_finding(f) for f in findings]}"
                            ),
                        }
                    ],
                },
            ],
        }

        try:
            response = httpx.post(
                "https://api.openai.com/v1/responses",
                headers={
                    "Authorization": f"Bearer {self.api_key}",
                    "Content-Type": "application/json",
                },
                json=payload,
                timeout=30.0,
            )
            response.raise_for_status()
            data = response.json()
            ai_summary = data.get("output_text") or fallback
        except Exception:
            ai_summary = fallback

        return ai_summary, build_report_markdown(summary, findings, ai_summary)

    @staticmethod
    def _serialize_finding(finding: Finding) -> dict:
        return {
            "service_name": finding.service_name,
            "resource_id": finding.resource_id,
            "resource_name": finding.resource_name,
            "resource_type": finding.resource_type,
            "region": finding.region,
            "severity": finding.severity,
            "title": finding.title,
            "monthly_savings": float(finding.monthly_savings),
            "description": finding.description,
            "recommendation": finding.recommendation,
        }


def persist_report(ai_summary: str, markdown_body: str, findings: list[Finding]) -> Report:
    top_opportunity = findings[0].title if findings else "No findings"
    return Report(
        generated_at=datetime.utcnow(),
        ai_summary=ai_summary,
        markdown_body=markdown_body,
        top_opportunity=top_opportunity,
    )
