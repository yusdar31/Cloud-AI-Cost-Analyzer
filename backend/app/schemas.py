from datetime import date, datetime

from pydantic import BaseModel


class OverviewResponse(BaseModel):
    summary_date: date
    total_cost: float
    forecast_cost: float
    estimated_savings: float
    delta_percent: float
    budget_target: float
    budget_variance: float
    budget_variance_percent: float


class BreakdownItem(BaseModel):
    service_name: str
    amount: float


class SessionUserResponse(BaseModel):
    id: int
    username: str
    display_name: str
    role: str


class AuthLoginRequest(BaseModel):
    username: str
    password: str


class BudgetTargetResponse(BaseModel):
    budget_month: date
    amount: float
    updated_at: datetime
    updated_by_name: str


class BudgetTargetUpdateRequest(BaseModel):
    amount: float


class AuditEventResponse(BaseModel):
    id: int
    category: str
    event_type: str
    actor_name: str
    actor_role: str
    message: str
    target_type: str
    target_label: str
    target_path: str
    created_at: datetime


class FindingActivityResponse(BaseModel):
    id: int
    event_type: str
    message: str
    created_at: datetime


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
    owner_name: str
    review_notes: str
    detected_at: datetime
    metadata_json: dict
    activities: list[FindingActivityResponse]


class FindingUpdateRequest(BaseModel):
    status: str | None = None
    owner_name: str | None = None
    review_notes: str | None = None


class PaginatedFindingsResponse(BaseModel):
    items: list[FindingResponse]
    total: int
    page: int
    page_size: int
    open_count: int
    services: list[str]


class TrendPoint(BaseModel):
    label: str
    total_cost: float
    estimated_savings: float


class RecommendationResponse(BaseModel):
    id: int
    generated_at: datetime
    ai_summary: str
    markdown_body: str
    top_opportunity: str


class ReportHistoryItem(BaseModel):
    id: int
    generated_at: datetime
    top_opportunity: str
    ai_summary: str


class CollectionResult(BaseModel):
    summary_date: date
    findings_detected: int
    estimated_savings: float
    source_mode: str


# Added by Antigravity - Chatbot Feature
from enum import Enum

class ChatRole(str, Enum):
    USER = "user"
    ASSISTANT = "assistant"
    SYSTEM = "system"

class ChatMessage(BaseModel):
    role: ChatRole
    content: str

class ChatRequest(BaseModel):
    messages: list[ChatMessage]

class ChatResponse(BaseModel):
    content: str

class AWSAccountBase(BaseModel):
    account_name: str
    access_key_id: str
    region: str

class AWSAccountCreate(AWSAccountBase):
    secret_access_key: str

class AWSAccountResponse(AWSAccountBase):
    id: int
    is_active: bool
    created_at: datetime
