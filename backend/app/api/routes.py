from pathlib import Path
from datetime import UTC, date, datetime

from fastapi import APIRouter, Cookie, Depends, HTTPException, Query, Response, status
from fastapi.responses import Response as RawResponse
from sqlalchemy import case, func, or_, select, text
from sqlalchemy.orm import Session, selectinload

from app.core.config import get_settings
from app.db import get_session
from app.models import AuditEvent, BudgetTarget, CostSummary, Finding, FindingActivity, Report, ServiceCost, User, UserSession, AWSAccount
from app.schemas import (
    AuditEventResponse,
    AuthLoginRequest,
    BreakdownItem,
    BudgetTargetResponse,
    BudgetTargetUpdateRequest,
    ChatRequest, # Added by Antigravity
    ChatResponse, # Added by Antigravity
    CollectionResult,
    FindingActivityResponse,
    FindingUpdateRequest,
    FindingResponse,
    OverviewResponse,
    PaginatedFindingsResponse,
    ReportHistoryItem,
    RecommendationResponse,
    SessionUserResponse,
    TrendPoint,
    AWSAccountCreate,
    AWSAccountResponse,
)
from app.services.aws_collector import AWSCollector
from app.services.recommendations import RecommendationService, persist_report
from app.services.reporting import export_csv, export_markdown, export_pdf
from app.services.remediation import RemediationService # Added by Antigravity
from app.services.chat_service import ChatService # Added by Antigravity
from app.services.security import SESSION_DURATION, issue_session_token, session_expiry, verify_password
from app.core.crypto import encrypt_secret

router = APIRouter()

ALLOWED_FINDING_STATUSES = {"open", "acknowledged", "in_progress", "resolved"}
ALLOWED_FINDING_SEVERITIES = {"HIGH", "MEDIUM", "LOW"}
ALLOWED_FINDING_SORTS = {"savings", "detected_at", "severity", "title"}
ALLOWED_USER_ROLES = {"admin", "reviewer", "viewer"}
SESSION_COOKIE_NAME = "cloudcost_session"


def month_start(value: date) -> date:
    return value.replace(day=1)


def serialize_user(user: User) -> SessionUserResponse:
    return SessionUserResponse(
        id=user.id,
        username=user.username,
        display_name=user.display_name,
        role=user.role,
    )


def serialize_budget_target(item: BudgetTarget) -> BudgetTargetResponse:
    return BudgetTargetResponse(
        budget_month=item.budget_month,
        amount=float(item.amount),
        updated_at=item.updated_at,
        updated_by_name=item.updated_by.display_name if item.updated_by is not None else "System",
    )


def serialize_audit_event(item: AuditEvent) -> AuditEventResponse:
    return AuditEventResponse(
        id=item.id,
        category=item.category,
        event_type=item.event_type,
        actor_name=item.actor_name,
        actor_role=item.actor_role,
        message=item.message,
        target_type=item.target_type,
        target_label=item.target_label,
        target_path=item.target_path,
        created_at=item.created_at,
    )


def get_current_budget(session: Session, summary_date: date) -> BudgetTarget | None:
    return session.scalar(
        select(BudgetTarget)
        .options(selectinload(BudgetTarget.updated_by))
        .where(BudgetTarget.budget_month == month_start(summary_date))
    )


def build_budget_metrics(summary: CostSummary, budget: BudgetTarget | None) -> tuple[float, float, float]:
    budget_target = float(budget.amount) if budget is not None else 0.0
    if budget_target <= 0:
        return 0.0, 0.0, 0.0

    variance = float(summary.forecast_cost) - budget_target
    variance_percent = (variance / budget_target) * 100
    return budget_target, round(variance, 2), round(variance_percent, 2)


def write_audit_event(
    session: Session,
    *,
    category: str,
    event_type: str,
    actor_name: str,
    actor_role: str,
    message: str,
    target_type: str,
    target_label: str,
    target_path: str = "",
) -> None:
    session.add(
        AuditEvent(
            category=category,
            event_type=event_type,
            actor_name=actor_name,
            actor_role=actor_role,
            message=message,
            target_type=target_type,
            target_label=target_label,
            target_path=target_path,
        )
    )


def get_current_user(
    session_token: str | None = Cookie(default=None, alias=SESSION_COOKIE_NAME),
    session: Session = Depends(get_session),
) -> User:
    if not session_token:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Authentication required.")

    now = datetime.now(UTC).replace(tzinfo=None)
    user_session = session.scalar(
        select(UserSession)
        .options(selectinload(UserSession.user))
        .where(UserSession.token == session_token)
    )
    if user_session is None:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Session is invalid.")

    if user_session.expires_at <= now:
        session.delete(user_session)
        session.commit()
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Session has expired.")

    return user_session.user


def require_roles(*roles: str):
    allowed_roles = set(roles)

    def dependency(current_user: User = Depends(get_current_user)) -> User:
        if current_user.role not in allowed_roles:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="You do not have access to this action.")
        return current_user

    return dependency


def humanize_status(status: str) -> str:
    return status.replace("_", " ").title()


def describe_owner(owner_name: str) -> str:
    return owner_name or "Unassigned"


def serialize_finding_activity(item: FindingActivity) -> FindingActivityResponse:
    return FindingActivityResponse(
        id=item.id,
        event_type=item.event_type,
        message=item.message,
        created_at=item.created_at,
    )


def serialize_finding(item: Finding) -> FindingResponse:
    return FindingResponse(
        id=item.id,
        service_name=item.service_name,
        resource_id=item.resource_id,
        resource_name=item.resource_name,
        resource_type=item.resource_type,
        region=item.region,
        severity=item.severity,
        title=item.title,
        monthly_savings=float(item.monthly_savings),
        description=item.description,
        recommendation=item.recommendation,
        status=item.status,
        owner_name=item.owner_name,
        review_notes=item.review_notes,
        detected_at=item.detected_at,
        metadata_json=item.metadata_json,
        activities=[serialize_finding_activity(activity) for activity in item.activities[:8]],
    )


def serialize_report(report: Report) -> RecommendationResponse:
    return RecommendationResponse(
        id=report.id,
        generated_at=report.generated_at,
        ai_summary=report.ai_summary,
        markdown_body=report.markdown_body,
        top_opportunity=report.top_opportunity,
    )


@router.get("/health")
def healthcheck(session: Session = Depends(get_session)) -> dict:
    session.execute(text("SELECT 1"))
    return {"status": "ok"}


@router.post("/auth/login", response_model=SessionUserResponse)
def login(
    payload: AuthLoginRequest,
    response: Response,
    session: Session = Depends(get_session),
) -> SessionUserResponse:
    user = session.scalar(select(User).where(User.username == payload.username.strip().lower()))
    if user is None or not verify_password(payload.password, user.password_hash):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid username or password.")

    now = datetime.now(UTC).replace(tzinfo=None)
    expired_sessions = session.scalars(select(UserSession).where(UserSession.expires_at <= now)).all()
    for expired_session in expired_sessions:
        session.delete(expired_session)

    new_session = UserSession(
        user_id=user.id,
        token=issue_session_token(),
        expires_at=session_expiry(),
    )
    session.add(new_session)
    session.commit()

    response.set_cookie(
        key=SESSION_COOKIE_NAME,
        value=new_session.token,
        httponly=True,
        samesite="lax",
        secure=False,
        max_age=int(SESSION_DURATION.total_seconds()),
    )
    return serialize_user(user)


@router.post("/auth/logout")
def logout(
    response: Response,
    session_token: str | None = Cookie(default=None, alias=SESSION_COOKIE_NAME),
    session: Session = Depends(get_session),
) -> dict:
    if session_token:
        existing_session = session.scalar(select(UserSession).where(UserSession.token == session_token))
        if existing_session is not None:
            session.delete(existing_session)
            session.commit()

    response.delete_cookie(key=SESSION_COOKIE_NAME, httponly=True, samesite="lax", secure=False)
    return {"status": "signed_out"}


@router.get("/auth/me", response_model=SessionUserResponse)
def get_authenticated_user(current_user: User = Depends(get_current_user)) -> SessionUserResponse:
    return serialize_user(current_user)


@router.get("/users", response_model=list[SessionUserResponse])
def get_users(
    current_user: User = Depends(get_current_user),
    session: Session = Depends(get_session),
) -> list[SessionUserResponse]:
    users = session.scalars(select(User).order_by(User.display_name.asc())).all()
    return [serialize_user(user) for user in users]


@router.get("/overview", response_model=OverviewResponse)
def get_overview(
    current_user: User = Depends(get_current_user),
    session: Session = Depends(get_session),
) -> OverviewResponse:
    summaries = session.scalars(select(CostSummary).order_by(CostSummary.summary_date.desc()).limit(2)).all()
    if not summaries:
        raise HTTPException(status_code=404, detail="No summary data available.")

    current = summaries[0]
    previous = summaries[1] if len(summaries) > 1 else current
    previous_total = float(previous.total_cost) or 1.0
    delta_percent = ((float(current.total_cost) - previous_total) / previous_total) * 100
    budget = get_current_budget(session, current.summary_date)
    budget_target, budget_variance, budget_variance_percent = build_budget_metrics(current, budget)
    return OverviewResponse(
        summary_date=current.summary_date,
        total_cost=float(current.total_cost),
        forecast_cost=float(current.forecast_cost),
        estimated_savings=float(current.estimated_savings),
        delta_percent=round(delta_percent, 2),
        budget_target=budget_target,
        budget_variance=budget_variance,
        budget_variance_percent=budget_variance_percent,
    )


@router.get("/breakdown", response_model=list[BreakdownItem])
def get_breakdown(
    current_user: User = Depends(get_current_user),
    session: Session = Depends(get_session),
) -> list[BreakdownItem]:
    latest_summary = session.scalars(select(CostSummary).order_by(CostSummary.summary_date.desc()).limit(1)).first()
    if latest_summary is None:
        return []

    items = session.scalars(
        select(ServiceCost).where(ServiceCost.summary_id == latest_summary.id).order_by(ServiceCost.amount.desc())
    ).all()
    return [BreakdownItem(service_name=item.service_name, amount=float(item.amount)) for item in items]


@router.get("/activities", response_model=list[AuditEventResponse])
def get_activities(
    category: str | None = Query(default=None),
    limit: int = Query(default=40, ge=1, le=200),
    current_user: User = Depends(get_current_user),
    session: Session = Depends(get_session),
) -> list[AuditEventResponse]:
    query = select(AuditEvent).order_by(AuditEvent.created_at.desc())
    if category:
        query = query.where(AuditEvent.category == category.strip().lower())

    items = session.scalars(query.limit(limit)).all()
    return [serialize_audit_event(item) for item in items]


@router.get("/budget/current", response_model=BudgetTargetResponse)
def get_budget_target(
    current_user: User = Depends(get_current_user),
    session: Session = Depends(get_session),
) -> BudgetTargetResponse:
    latest_summary = session.scalars(select(CostSummary).order_by(CostSummary.summary_date.desc()).limit(1)).first()
    if latest_summary is None:
        raise HTTPException(status_code=404, detail="No summary data available.")

    budget = get_current_budget(session, latest_summary.summary_date)
    if budget is None:
        raise HTTPException(status_code=404, detail="No budget target configured for the current month.")
    return serialize_budget_target(budget)


@router.put("/budget/current", response_model=BudgetTargetResponse)
def update_budget_target(
    payload: BudgetTargetUpdateRequest,
    current_user: User = Depends(require_roles("admin")),
    session: Session = Depends(get_session),
) -> BudgetTargetResponse:
    latest_summary = session.scalars(select(CostSummary).order_by(CostSummary.summary_date.desc()).limit(1)).first()
    if latest_summary is None:
        raise HTTPException(status_code=404, detail="No summary data available.")
    if payload.amount <= 0:
        raise HTTPException(status_code=400, detail="Budget amount must be greater than zero.")

    target_month = month_start(latest_summary.summary_date)
    budget = session.scalar(select(BudgetTarget).where(BudgetTarget.budget_month == target_month))
    now = datetime.now(UTC).replace(tzinfo=None)
    if budget is None:
        budget = BudgetTarget(
            budget_month=target_month,
            amount=round(payload.amount, 2),
            updated_by_user_id=current_user.id,
            updated_at=now,
        )
        previous_amount = 0.0
    else:
        previous_amount = float(budget.amount)
        budget.amount = round(payload.amount, 2)
        budget.updated_by_user_id = current_user.id
        budget.updated_at = now

    session.add(budget)
    write_audit_event(
        session,
        category="budget",
        event_type="budget_updated",
        actor_name=current_user.display_name,
        actor_role=current_user.role,
        message=f"Updated monthly budget from ${previous_amount:.2f} to ${float(budget.amount):.2f}.",
        target_type="budget",
        target_label=target_month.strftime("%B %Y"),
        target_path="/",
    )
    session.commit()
    refreshed_budget = get_current_budget(session, latest_summary.summary_date)
    if refreshed_budget is None:
        raise HTTPException(status_code=404, detail="Budget target could not be loaded after update.")
    return serialize_budget_target(refreshed_budget)


@router.get("/findings", response_model=PaginatedFindingsResponse)
def get_findings(
    q: str | None = Query(default=None),
    severity: str | None = Query(default=None),
    status: str | None = Query(default=None),
    service: str | None = Query(default=None),
    sort_by: str = Query(default="savings"),
    sort_order: str = Query(default="desc", pattern="^(asc|desc)$"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=8, ge=1, le=100),
    current_user: User = Depends(get_current_user),
    session: Session = Depends(get_session),
) -> PaginatedFindingsResponse:
    severity_rank = case(
        (Finding.severity == "HIGH", 0),
        (Finding.severity == "MEDIUM", 1),
        else_=2,
    )

    normalized_sort_by = sort_by if sort_by in ALLOWED_FINDING_SORTS else "savings"
    query = select(Finding).options(selectinload(Finding.activities))
    count_query = select(func.count()).select_from(Finding)

    filters = []
    if q:
        search_term = f"%{q.strip()}%"
        filters.append(
            or_(
                Finding.resource_id.ilike(search_term),
                Finding.resource_name.ilike(search_term),
                Finding.title.ilike(search_term),
                Finding.description.ilike(search_term),
                Finding.service_name.ilike(search_term),
                Finding.region.ilike(search_term),
            )
        )

    if severity:
        normalized_severity = severity.strip().upper()
        if normalized_severity in ALLOWED_FINDING_SEVERITIES:
            filters.append(Finding.severity == normalized_severity)

    if status:
        normalized_status = status.strip().lower()
        if normalized_status in ALLOWED_FINDING_STATUSES:
            filters.append(Finding.status == normalized_status)

    if service:
        normalized_service = service.strip()
        if normalized_service:
            filters.append(Finding.service_name == normalized_service)

    for predicate in filters:
        query = query.where(predicate)
        count_query = count_query.where(predicate)

    sort_expression = {
        "savings": Finding.monthly_savings,
        "detected_at": Finding.detected_at,
        "severity": severity_rank,
        "title": Finding.title,
    }[normalized_sort_by]
    ordered_expression = sort_expression.asc() if sort_order == "asc" else sort_expression.desc()

    findings = session.scalars(
        query.order_by(ordered_expression, severity_rank, Finding.monthly_savings.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
    ).all()
    total = session.scalar(count_query) or 0
    open_count = session.scalar(select(func.count()).select_from(Finding).where(Finding.status == "open")) or 0
    services = session.scalars(select(Finding.service_name).distinct().order_by(Finding.service_name.asc())).all()

    return PaginatedFindingsResponse(
        items=[serialize_finding(item) for item in findings],
        total=total,
        page=page,
        page_size=page_size,
        open_count=open_count,
        services=services,
    )


@router.get("/findings/{finding_id}", response_model=FindingResponse)
def get_finding_detail(
    finding_id: int,
    current_user: User = Depends(get_current_user),
    session: Session = Depends(get_session),
) -> FindingResponse:
    finding = session.scalar(select(Finding).options(selectinload(Finding.activities)).where(Finding.id == finding_id))
    if finding is None:
        raise HTTPException(status_code=404, detail="Finding not found.")
    return serialize_finding(finding)


@router.patch("/findings/{finding_id}", response_model=FindingResponse)
def update_finding(
    finding_id: int,
    payload: FindingUpdateRequest,
    current_user: User = Depends(require_roles("admin", "reviewer")),
    session: Session = Depends(get_session),
) -> FindingResponse:
    finding = session.scalar(select(Finding).options(selectinload(Finding.activities)).where(Finding.id == finding_id))
    if finding is None:
        raise HTTPException(status_code=404, detail="Finding not found.")

    if payload.status is not None:
        next_status = payload.status.strip().lower()
        if next_status not in ALLOWED_FINDING_STATUSES:
            raise HTTPException(status_code=400, detail="Unsupported finding status.")
        if next_status != finding.status:
            session.add(
                FindingActivity(
                    finding_id=finding.id,
                    event_type="status_changed",
                    message=f"Status changed from {humanize_status(finding.status)} to {humanize_status(next_status)}.",
                )
            )
            write_audit_event(
                session,
                category="findings",
                event_type="status_changed",
                actor_name=current_user.display_name,
                actor_role=current_user.role,
                message=(
                    f"Changed finding status from {humanize_status(finding.status)} "
                    f"to {humanize_status(next_status)}."
                ),
                target_type="finding",
                target_label=finding.title,
                target_path=f"/findings/{finding.id}",
            )
            finding.status = next_status

    if payload.owner_name is not None:
        next_owner = payload.owner_name.strip()
        if next_owner != finding.owner_name:
            session.add(
                FindingActivity(
                    finding_id=finding.id,
                    event_type="owner_changed",
                    message=f"Owner changed from {describe_owner(finding.owner_name)} to {describe_owner(next_owner)}.",
                )
            )
            write_audit_event(
                session,
                category="findings",
                event_type="owner_changed",
                actor_name=current_user.display_name,
                actor_role=current_user.role,
                message=(
                    f"Reassigned finding owner from {describe_owner(finding.owner_name)} "
                    f"to {describe_owner(next_owner)}."
                ),
                target_type="finding",
                target_label=finding.title,
                target_path=f"/findings/{finding.id}",
            )
            finding.owner_name = next_owner

    if payload.review_notes is not None:
        next_notes = payload.review_notes.strip()
        if next_notes != finding.review_notes:
            message = "Review notes added." if not finding.review_notes and next_notes else "Review notes updated."
            if finding.review_notes and not next_notes:
                message = "Review notes cleared."
            session.add(
                FindingActivity(
                    finding_id=finding.id,
                    event_type="notes_updated",
                    message=message,
                )
            )
            write_audit_event(
                session,
                category="findings",
                event_type="notes_updated",
                actor_name=current_user.display_name,
                actor_role=current_user.role,
                message=f"{message.rstrip('.')} for {finding.title}.",
                target_type="finding",
                target_label=finding.title,
                target_path=f"/findings/{finding.id}",
            )
            finding.review_notes = next_notes

    session.add(finding)
    session.commit()
    refreshed_finding = session.scalar(select(Finding).options(selectinload(Finding.activities)).where(Finding.id == finding_id))
    if refreshed_finding is None:
        raise HTTPException(status_code=404, detail="Finding not found after update.")
    return serialize_finding(refreshed_finding)


# Added by Antigravity - Auto Remediation Feature
@router.post("/findings/{finding_id}/remediate", response_model=FindingResponse)
def remediate_finding(
    finding_id: int,
    current_user: User = Depends(require_roles("admin")),
    session: Session = Depends(get_session),
) -> FindingResponse:
    finding = session.scalar(select(Finding).options(selectinload(Finding.activities)).where(Finding.id == finding_id))
    if finding is None:
        raise HTTPException(status_code=404, detail="Finding not found.")
    
    if finding.status == "resolved":
        raise HTTPException(status_code=400, detail="Finding is already resolved.")

    remediator = RemediationService(session)
    try:
        success_msg = remediator.remediate(finding)
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

    finding.status = "resolved"
    
    session.add(
        FindingActivity(
            finding_id=finding.id,
            event_type="automated_remediation",
            message=success_msg,
        )
    )
    
    write_audit_event(
        session,
        category="findings",
        event_type="automated_remediation",
        actor_name=current_user.display_name,
        actor_role=current_user.role,
        message=f"Auto-remediated {finding.title}: {success_msg}",
        target_type="finding",
        target_label=finding.title,
        target_path=f"/findings/{finding.id}",
    )
    
    session.add(finding)
    session.commit()
    session.refresh(finding)
    return serialize_finding(finding)

@router.post("/findings/{finding_id}/generate-script")
def generate_remediation_script(
    finding_id: int,
    type: str = Query("cli", description="Type of script to generate (cli or terraform)"),
    current_user: User = Depends(require_roles("admin", "reviewer")),
    session: Session = Depends(get_session),
) -> dict:
    finding = session.scalar(select(Finding).where(Finding.id == finding_id))
    if finding is None:
        raise HTTPException(status_code=404, detail="Finding not found.")

    chat_service = ChatService()
    script = chat_service.generate_remediation_script(finding, script_type=type)
    
    return {"script": script, "type": type}

# Added by Antigravity - Chatbot Feature
@router.post("/chat", response_model=ChatResponse)
def chat_with_ai(
    payload: ChatRequest,
    current_user: User = Depends(get_current_user),
    session: Session = Depends(get_session),
) -> ChatResponse:
    summary = session.scalars(select(CostSummary).order_by(CostSummary.summary_date.desc()).limit(1)).first()
    if summary is None:
        raise HTTPException(status_code=404, detail="No cost summary available to chat about.")

    # Get open findings for context
    findings = session.scalars(select(Finding).where(Finding.status == "open").order_by(Finding.monthly_savings.desc())).all()

    chat_service = ChatService()
    reply = chat_service.generate_chat_response(summary, findings, payload.messages)
    
    return ChatResponse(content=reply)


@router.get("/trends", response_model=list[TrendPoint])
def get_trends(
    window: str = Query(default="30d", pattern="^(30d|12m)$"),
    current_user: User = Depends(get_current_user),
    session: Session = Depends(get_session),
) -> list[TrendPoint]:
    limit = 30 if window == "30d" else 12
    summaries = (
        session.scalars(select(CostSummary).order_by(CostSummary.summary_date.desc()).limit(limit)).all()[::-1]
    )
    return [
        TrendPoint(
            label=item.summary_date.strftime("%d %b") if window == "30d" else item.summary_date.strftime("%b %Y"),
            total_cost=float(item.total_cost),
            estimated_savings=float(item.estimated_savings),
        )
        for item in summaries
    ]


@router.get("/recommendations/latest", response_model=RecommendationResponse)
def get_latest_recommendation(
    current_user: User = Depends(get_current_user),
    session: Session = Depends(get_session),
) -> RecommendationResponse:
    report = session.scalars(select(Report).order_by(Report.generated_at.desc()).limit(1)).first()
    if report is None:
        raise HTTPException(status_code=404, detail="No AI recommendation report available.")
    return serialize_report(report)


@router.get("/reports", response_model=list[ReportHistoryItem])
def get_reports(
    current_user: User = Depends(get_current_user),
    session: Session = Depends(get_session),
) -> list[ReportHistoryItem]:
    reports = session.scalars(select(Report).order_by(Report.generated_at.desc())).all()
    return [
        ReportHistoryItem(
            id=report.id,
            generated_at=report.generated_at,
            top_opportunity=report.top_opportunity,
            ai_summary=report.ai_summary,
        )
        for report in reports
    ]


@router.get("/reports/{report_id}", response_model=RecommendationResponse)
def get_report_detail(
    report_id: int,
    current_user: User = Depends(get_current_user),
    session: Session = Depends(get_session),
) -> RecommendationResponse:
    report = session.get(Report, report_id)
    if report is None:
        raise HTTPException(status_code=404, detail="Report not found.")
    return serialize_report(report)


@router.post("/recommendations/refresh", response_model=RecommendationResponse)
def refresh_recommendation(
    current_user: User = Depends(require_roles("admin", "reviewer")),
    session: Session = Depends(get_session),
) -> RecommendationResponse:
    summary = session.scalars(select(CostSummary).order_by(CostSummary.summary_date.desc()).limit(1)).first()
    if summary is None:
        raise HTTPException(status_code=404, detail="No cost summary available.")

    findings = session.scalars(select(Finding).order_by(Finding.monthly_savings.desc())).all()
    prompt_path = Path("prompts/finops_recommendation.md")
    prompt_template = prompt_path.read_text(encoding="utf-8") if prompt_path.exists() else "Provide concise FinOps advice."
    settings = get_settings()
    service = RecommendationService(settings.openai_api_key, settings.openai_model)
    ai_summary, markdown_body = service.generate(summary, findings, prompt_template)

    report = persist_report(ai_summary, markdown_body, findings)
    session.add(report)
    session.flush()
    write_audit_event(
        session,
        category="reports",
        event_type="report_refreshed",
        actor_name=current_user.display_name,
        actor_role=current_user.role,
        message=f"Generated a fresh AI recommendation report with top opportunity: {report.top_opportunity}.",
        target_type="report",
        target_label=report.top_opportunity,
        target_path=f"/reports/{report.id}" if report.id else "",
    )
    session.commit()
    session.refresh(report)

    return serialize_report(report)


@router.post("/collector/run", response_model=CollectionResult)
def run_collection(
    current_user: User = Depends(require_roles("admin")),
    session: Session = Depends(get_session),
) -> CollectionResult:
    collector = AWSCollector(get_settings(), session)
    result = collector.collect(session)
    write_audit_event(
        session,
        category="collector",
        event_type="collection_run",
        actor_name=current_user.display_name,
        actor_role=current_user.role,
        message=f"Ran cost collection and detected {result['findings_detected']} findings.",
        target_type="collector",
        target_label=str(result["summary_date"]),
        target_path="/",
    )
    session.commit()
    return CollectionResult(**result)


@router.get("/reports/export")
def export_report(
    format: str = Query(default="md", pattern="^(md|csv|pdf)$"),
    report_id: int | None = Query(default=None),
    current_user: User = Depends(get_current_user),
    session: Session = Depends(get_session),
) -> RawResponse:
    selected_report = (
        session.get(Report, report_id)
        if report_id is not None
        else session.scalars(select(Report).order_by(Report.generated_at.desc()).limit(1)).first()
    )
    if selected_report is None:
        raise HTTPException(status_code=404, detail="No report available.")

    if format == "md":
        content = export_markdown(selected_report)
        media_type = "text/markdown"
        filename = f"cloudcost-report-{selected_report.id}.md"
    elif format == "csv":
        content = export_csv(session)
        media_type = "text/csv"
        filename = "cloudcost-findings.csv"
    else:
        content = export_pdf(selected_report)
        media_type = "application/pdf"
        filename = f"cloudcost-report-{selected_report.id}.pdf"

    headers = {"Content-Disposition": f'attachment; filename="{filename}"'}
    return RawResponse(content=content, media_type=media_type, headers=headers)


@router.get("/notifications/daily")
def build_daily_digest(
    current_user: User = Depends(get_current_user),
    session: Session = Depends(get_session),
) -> dict:
    summary = session.scalars(select(CostSummary).order_by(CostSummary.summary_date.desc()).limit(1)).first()
    if summary is None:
        raise HTTPException(status_code=404, detail="No summary data available.")

    findings = session.scalars(select(Finding).order_by(Finding.monthly_savings.desc()).limit(5)).all()
    lines = [
        "AWS Daily Cost Optimization Report",
        "",
        f"Current Month Spend: ${float(summary.total_cost):.2f}",
        f"Forecast End of Month: ${float(summary.forecast_cost):.2f}",
        f"Potential Savings: ${float(summary.estimated_savings):.2f}/month",
        "",
        "Findings:",
    ]
    for finding in findings:
        lines.append(
            f"* {finding.title} on {finding.resource_name or finding.resource_id} "
            f"({finding.service_name}, {finding.region}) -> save ${float(finding.monthly_savings):.2f}"
        )
    
    return {"text": "\n".join(lines)}

# Added by Antigravity - AWS Account Management
@router.get("/accounts", response_model=list[AWSAccountResponse])
def get_aws_accounts(
    current_user: User = Depends(get_current_user),
    session: Session = Depends(get_session),
) -> list[AWSAccountResponse]:
    accounts = session.scalars(select(AWSAccount).order_by(AWSAccount.created_at.desc())).all()
    return [
        AWSAccountResponse(
            id=acc.id,
            account_name=acc.account_name,
            access_key_id=acc.access_key_id,
            region=acc.region,
            is_active=acc.is_active,
            created_at=acc.created_at
        ) for acc in accounts
    ]

@router.post("/accounts", response_model=AWSAccountResponse)
def create_aws_account(
    payload: AWSAccountCreate,
    current_user: User = Depends(require_roles("admin")),
    session: Session = Depends(get_session),
) -> AWSAccountResponse:
    # If this is the first account, make it active
    is_first = session.scalar(select(func.count(AWSAccount.id))) == 0
    
    encrypted_secret = encrypt_secret(payload.secret_access_key)
    
    new_account = AWSAccount(
        account_name=payload.account_name,
        access_key_id=payload.access_key_id,
        secret_access_key=encrypted_secret,
        region=payload.region,
        is_active=is_first
    )
    
    session.add(new_account)
    session.commit()
    session.refresh(new_account)
    
    return AWSAccountResponse(
        id=new_account.id,
        account_name=new_account.account_name,
        access_key_id=new_account.access_key_id,
        region=new_account.region,
        is_active=new_account.is_active,
        created_at=new_account.created_at
    )

@router.delete("/accounts/{account_id}")
def delete_aws_account(
    account_id: int,
    current_user: User = Depends(require_roles("admin")),
    session: Session = Depends(get_session),
) -> dict:
    account = session.get(AWSAccount, account_id)
    if not account:
        raise HTTPException(status_code=404, detail="Account not found.")
        
    was_active = account.is_active
    session.delete(account)
    session.commit()
    
    # If the active account was deleted, set another one as active
    if was_active:
        first_remaining = session.scalars(select(AWSAccount).limit(1)).first()
        if first_remaining:
            first_remaining.is_active = True
            session.commit()
            
    return {"status": "success"}

@router.post("/accounts/{account_id}/activate")
def activate_aws_account(
    account_id: int,
    current_user: User = Depends(require_roles("admin")),
    session: Session = Depends(get_session),
) -> dict:
    account = session.get(AWSAccount, account_id)
    if not account:
        raise HTTPException(status_code=404, detail="Account not found.")
        
    # Deactivate all
    session.execute(
        AWSAccount.__table__.update().values(is_active=False)
    )
    # Activate target
    account.is_active = True
    session.commit()
    
    return {"status": "success"}
