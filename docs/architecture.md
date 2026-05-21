# Architecture Notes

## Runtime topology

- `frontend/` runs a Next.js dashboard for cost overview, findings, recommendations, and trends.
- `backend/` exposes a FastAPI API for data collection, dashboard reads, report export, and notification payloads.
- `postgres` stores historical cost summaries, findings, and AI-generated reports.
- `agents/runner.py` schedules collection plus AI refresh jobs.
- `agents/telegram_bot.py` sends Telegram digests using backend-generated summaries.

## Data flow

1. AWS Cost Explorer, CloudWatch, EC2, RDS, EBS, and S3 data are collected by the backend collector.
2. Cost summaries, service breakdowns, and findings are stored in PostgreSQL.
3. The recommendation service generates a natural-language summary, with a rule-based fallback when no LLM key is configured.
4. FastAPI serves the dashboard, report exports, and Telegram digest payload.
5. Docker Compose runs the entire platform locally for MVP demos.

## AWS-facing infrastructure

- Terraform provisions a read-only IAM role and policy for collection.
- Terraform provisions an SNS topic plus AWS Budget notifications.
- Terraform provisions a billing alarm to highlight cost spikes.
- `USE_DEMO_DATA=true` keeps the project demo-friendly even without live AWS access.
