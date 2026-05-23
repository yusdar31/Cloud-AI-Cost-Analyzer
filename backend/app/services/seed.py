from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import AuditEvent, BudgetTarget, CostSummary, Finding, Report, ServiceCost, User
from app.services.demo_data import dashboard_seed
from app.services.recommendations import build_rule_based_summary, build_report_markdown
from app.services.security import hash_password


def ensure_demo_users(session: Session) -> None:
    demo_users = [
        {
            "username": "admin",
            "display_name": "Avery Admin",
            "role": "admin",
            "password": "admin123!",
        },
        {
            "username": "reviewer",
            "display_name": "Riley Reviewer",
            "role": "reviewer",
            "password": "review123!",
        },
        {
            "username": "viewer",
            "display_name": "Casey Viewer",
            "role": "viewer",
            "password": "viewer123!",
        },
    ]

    for item in demo_users:
        existing = session.scalar(select(User).where(User.username == item["username"]))
        if existing is None:
            session.add(
                User(
                    username=item["username"],
                    display_name=item["display_name"],
                    role=item["role"],
                    password_hash=hash_password(item["password"]),
                )
            )


def ensure_budget_target(session: Session, latest_summary: CostSummary | None) -> None:
    if latest_summary is None:
        return

    budget_month = latest_summary.summary_date.replace(day=1)
    existing_budget = session.scalar(select(BudgetTarget).where(BudgetTarget.budget_month == budget_month))
    if existing_budget is None:
        session.add(
            BudgetTarget(
                budget_month=budget_month,
                amount=round(float(latest_summary.forecast_cost) * 0.92, 2),
            )
        )


def ensure_workspace_defaults(session: Session) -> None:
    ensure_demo_users(session)

    latest_summary = session.scalars(select(CostSummary).order_by(CostSummary.summary_date.desc())).first()
    ensure_budget_target(session, latest_summary)

    findings = session.scalars(select(Finding).order_by(Finding.monthly_savings.desc())).all()
    has_report = session.scalar(select(Report.id).limit(1))
    if latest_summary is not None and has_report is None:
        ai_summary = build_rule_based_summary(latest_summary, findings)
        session.add(
            Report(
                ai_summary=ai_summary,
                markdown_body=build_report_markdown(latest_summary, findings, ai_summary),
                top_opportunity=findings[0].title if findings else "No findings",
            )
        )

    has_audit_event = session.scalar(select(AuditEvent.id).limit(1))
    if has_audit_event is None:
        session.add(
            AuditEvent(
                category="collector",
                event_type="workspace_initialized",
                actor_name="System",
                actor_role="system",
                message="Workspace defaults were initialized for the current environment.",
                target_type="workspace",
                target_label="CloudCost Analytics",
                target_path="/",
            )
        )

    session.commit()


def seed_demo_data(session: Session) -> None:
    has_summary = session.scalar(select(CostSummary.id).limit(1))
    latest_summary = None

    if has_summary is None:
        dataset = dashboard_seed()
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
    else:
        latest_summary = session.scalars(select(CostSummary).order_by(CostSummary.summary_date.desc())).first()

    ensure_workspace_defaults(session)
