from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import CostSummary, Finding, Report, ServiceCost
from app.services.demo_data import dashboard_seed
from app.services.recommendations import build_rule_based_summary, build_report_markdown


def seed_demo_data(session: Session) -> None:
    has_summary = session.scalar(select(CostSummary.id).limit(1))
    if has_summary is not None:
        return

    dataset = dashboard_seed()
    latest_summary = None
    for item in dataset["summaries"]:
        summary = CostSummary(**item)
        session.add(summary)
        latest_summary = summary

    session.flush()

    if latest_summary is not None:
        for service in dataset["breakdown"]:
            session.add(ServiceCost(summary_id=latest_summary.id, **service))

    for finding in dataset["findings"]:
        session.add(Finding(**finding))

    session.flush()

    findings = session.scalars(select(Finding).order_by(Finding.monthly_savings.desc())).all()
    latest_summary = session.scalars(select(CostSummary).order_by(CostSummary.summary_date.desc())).first()
    if latest_summary is None:
        session.commit()
        return

    ai_summary = build_rule_based_summary(latest_summary, findings)
    session.add(
        Report(
            ai_summary=ai_summary,
            markdown_body=build_report_markdown(latest_summary, findings, ai_summary),
            top_opportunity=findings[0].title if findings else "No findings",
        )
    )
    session.commit()

