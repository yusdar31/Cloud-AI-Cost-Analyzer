from datetime import date, datetime

from pydantic import BaseModel


class OverviewResponse(BaseModel):
    summary_date: date
    total_cost: float
    forecast_cost: float
    estimated_savings: float
    delta_percent: float


class BreakdownItem(BaseModel):
    service_name: str
    amount: float


class FindingResponse(BaseModel):
    id: int
    service_name: str
    resource_id: str
    resource_name: str
    resource_type: str
    region: str
    severity: str
    title: str
    monthly_savings: float
    description: str
    recommendation: str
    status: str
    detected_at: datetime
    metadata_json: dict


class TrendPoint(BaseModel):
    label: str
    total_cost: float
    estimated_savings: float


class RecommendationResponse(BaseModel):
    generated_at: datetime
    ai_summary: str
    markdown_body: str
    top_opportunity: str


class CollectionResult(BaseModel):
    summary_date: date
    findings_detected: int
    estimated_savings: float
    source_mode: str
