from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import Response
from sqlalchemy import case, select, text
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.db import get_session
from app.models import CostSummary, Finding, Report, ServiceCost
from app.schemas import (
    BreakdownItem,
    CollectionResult,
    FindingResponse,
    OverviewResponse,
    RecommendationResponse,
    TrendPoint,
)
from app.services.aws_collector import AWSCollector
from app.services.recommendations import RecommendationService, persist_report
from app.services.reporting import export_csv, export_markdown, export_pdf

router = APIRouter()


@router.get("/health")
def healthcheck(session: Session = Depends(get_session)) -> dict:
    session.execute(text("SELECT 1"))
    return {"status": "ok"}


@router.get("/overview", response_model=OverviewResponse)
def get_overview(session: Session = Depends(get_session)) -> OverviewResponse:
    summaries = session.scalars(select(CostSummary).order_by(CostSummary.summary_date.desc()).limit(2)).all()
    if not summaries:
        raise HTTPException(status_code=404, detail="No summary data available.")

    current = summaries[0]
    previous = summaries[1] if len(summaries) > 1 else current
    previous_total = float(previous.total_cost) or 1.0
    delta_percent = ((float(current.total_cost) - previous_total) / previous_total) * 100
    return OverviewResponse(
        summary_date=current.summary_date,
        total_cost=float(current.total_cost),
        forecast_cost=float(current.forecast_cost),
        estimated_savings=float(current.estimated_savings),
        delta_percent=round(delta_percent, 2),
    )


@router.get("/breakdown", response_model=list[BreakdownItem])
def get_breakdown(session: Session = Depends(get_session)) -> list[BreakdownItem]:
    latest_summary = session.scalars(select(CostSummary).order_by(CostSummary.summary_date.desc()).limit(1)).first()
    if latest_summary is None:
        return []

    items = session.scalars(
        select(ServiceCost).where(ServiceCost.summary_id == latest_summary.id).order_by(ServiceCost.amount.desc())
    ).all()
    return [BreakdownItem(service_name=item.service_name, amount=float(item.amount)) for item in items]


@router.get("/findings", response_model=list[FindingResponse])
def get_findings(session: Session = Depends(get_session)) -> list[FindingResponse]:
    order_rank = case(
        (Finding.severity == "HIGH", 0),
        (Finding.severity == "MEDIUM", 1),
        else_=2,
    )
    findings = session.scalars(select(Finding).order_by(order_rank, Finding.monthly_savings.desc())).all()
    return [
        FindingResponse(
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
            detected_at=item.detected_at,
            metadata_json=item.metadata_json,
        )
        for item in findings
    ]


@router.get("/trends", response_model=list[TrendPoint])
def get_trends(
    window: str = Query(default="30d", pattern="^(30d|12m)$"),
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
def get_latest_recommendation(session: Session = Depends(get_session)) -> RecommendationResponse:
    report = session.scalars(select(Report).order_by(Report.generated_at.desc()).limit(1)).first()
    if report is None:
        raise HTTPException(status_code=404, detail="No AI recommendation report available.")
    return RecommendationResponse(
        generated_at=report.generated_at,
        ai_summary=report.ai_summary,
        markdown_body=report.markdown_body,
        top_opportunity=report.top_opportunity,
    )


@router.post("/recommendations/refresh", response_model=RecommendationResponse)
def refresh_recommendation(session: Session = Depends(get_session)) -> RecommendationResponse:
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
    session.commit()
    session.refresh(report)

    return RecommendationResponse(
        generated_at=report.generated_at,
        ai_summary=report.ai_summary,
        markdown_body=report.markdown_body,
        top_opportunity=report.top_opportunity,
    )


@router.post("/collector/run", response_model=CollectionResult)
def run_collection(session: Session = Depends(get_session)) -> CollectionResult:
    collector = AWSCollector(get_settings())
    result = collector.collect(session)
    return CollectionResult(**result)


@router.get("/reports/export")
def export_report(
    format: str = Query(default="md", pattern="^(md|csv|pdf)$"),
    session: Session = Depends(get_session),
) -> Response:
    latest_report = session.scalars(select(Report).order_by(Report.generated_at.desc()).limit(1)).first()
    if latest_report is None:
        raise HTTPException(status_code=404, detail="No report available.")

    if format == "md":
        content = export_markdown(latest_report)
        media_type = "text/markdown"
        filename = "cloudcost-report.md"
    elif format == "csv":
        content = export_csv(session)
        media_type = "text/csv"
        filename = "cloudcost-findings.csv"
    else:
        content = export_pdf(latest_report)
        media_type = "application/pdf"
        filename = "cloudcost-report.pdf"

    headers = {"Content-Disposition": f'attachment; filename="{filename}"'}
    return Response(content=content, media_type=media_type, headers=headers)


@router.get("/notifications/daily")
def build_daily_digest(session: Session = Depends(get_session)) -> dict:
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
    return {"message": "\n".join(lines)}
