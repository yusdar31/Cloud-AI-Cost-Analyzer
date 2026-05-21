from __future__ import annotations

from io import BytesIO

from reportlab.lib.pagesizes import A4
from reportlab.pdfgen import canvas
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.models import Report


def export_markdown(report: Report) -> bytes:
    return report.markdown_body.encode("utf-8")


def export_csv(session: Session) -> bytes:
    rows = session.execute(
        text(
            "SELECT service_name, resource_name, resource_id, resource_type, region, severity, monthly_savings, title, recommendation "
            "FROM findings ORDER BY monthly_savings DESC"
        )
    ).all()
    lines = ["service_name,resource_name,resource_id,resource_type,region,severity,monthly_savings,title,recommendation"]
    for row in rows:
        escaped = [str(value).replace('"', '""') if value is not None else "" for value in row]
        lines.append(",".join(f'"{value}"' for value in escaped))
    return "\n".join(lines).encode("utf-8")


def export_pdf(report: Report) -> bytes:
    buffer = BytesIO()
    pdf = canvas.Canvas(buffer, pagesize=A4)
    width, height = A4
    y = height - 50

    pdf.setFont("Helvetica-Bold", 16)
    pdf.drawString(40, y, "CloudCost AI Advisor Report")
    y -= 28

    pdf.setFont("Helvetica", 10)
    for line in report.markdown_body.splitlines():
        text = line.strip() or " "
        pdf.drawString(40, y, text[:110])
        y -= 14
        if y < 60:
            pdf.showPage()
            pdf.setFont("Helvetica", 10)
            y = height - 40

    pdf.save()
    return buffer.getvalue()
