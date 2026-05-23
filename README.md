# CloudCost AI Advisor

CloudCost AI Advisor is an AI-powered AWS FinOps portfolio project that analyzes AWS billing and utilization data, identifies waste, and turns it into actionable recommendations, dashboards, exports, and Telegram digests.

## Repository structure

- `frontend/` Next.js dashboard
- `backend/` FastAPI API and data collection layer
- `agents/` scheduled collection and Telegram delivery workers
- `terraform/` IAM, budgets, SNS, and billing alarms
- `prompts/` GPT prompt templates
- `reports/` generated Markdown, PDF, and CSV outputs
- `.github/workflows/ci.yml` CI checks

## Local development

1. Copy `.env.example` to `.env`.
2. Keep `USE_DEMO_DATA=true` for a safe demo mode.
3. Start the stack:

```bash
docker compose up --build
```

If Docker Desktop hits a BuildKit export conflict during parallel builds on Windows, use the sequential helper instead:

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\start-local.ps1
```

4. Open `http://localhost:3000` for the dashboard.
5. Open `http://localhost:8000/docs` for the API docs.

## What this scaffold includes

- Cost overview, forecast, and savings metrics
- Service-level cost breakdown
- Optimization findings with severity and savings estimates
- AI recommendation endpoint with rule-based fallback
- Historical trend data for the dashboard
- Report export in Markdown, PDF, and CSV
- Telegram digest payload generation
- Scheduler workers for collection and notification

## Demo mode and live AWS mode

- `USE_DEMO_DATA=true` seeds realistic sample data into PostgreSQL so the app is immediately usable.
- `USE_DEMO_DATA=false` switches the collector to live AWS APIs using the configured credentials.

Expected AWS variables for live mode:

- `AWS_ACCESS_KEY_ID`
- `AWS_SECRET_ACCESS_KEY`
- `AWS_SESSION_TOKEN` when needed
- `AWS_REGION`
- `AWS_INCLUDE_ALL_REGIONS=true` to scan every enabled AWS region for resource findings
- `AWS_REGIONS=ap-southeast-1,us-east-1,eu-west-1` to limit scanning to selected regions

Behavior in live mode:

- Cost Explorer totals and service breakdown are account-level, so they already represent spend across AWS services.
- Resource-level findings are now scanned across all enabled regions by default.
- S3 checks are global and each bucket is labeled with its resolved bucket region.
- Current finding detectors cover `EC2`, `EBS`, `EBS Snapshot`, `S3`, `RDS`, `NAT Gateway`, `Load Balancer`, and `CloudWatch Logs`.

## Terraform

Terraform provisions:

- Read-only IAM policy and role for AWS data collection
- SNS topic for notifications
- Monthly AWS budget and notifications
- CloudWatch billing alarm for spend spikes

Note:

- The billing alarm is provisioned through `billing_region = "us-east-1"` because AWS billing metrics live there.

Run it with:

```bash
cd terraform
cp terraform.tfvars.example terraform.tfvars
terraform init
terraform plan
terraform apply
```

## Notes

- Without `OPENAI_API_KEY`, the platform still generates deterministic FinOps recommendations.
- `OPENAI_API_BASE` and `OPENAI_MODEL` can point both the AI summary and in-app chatbot to any OpenAI-compatible provider endpoint.
- Telegram delivery is skipped automatically if `TELEGRAM_BOT_TOKEN` or `TELEGRAM_CHAT_ID` is missing.
- Exported reports are generated from the latest saved recommendation report.
- `docker-compose.yml` now includes health checks so backend, agent, and bot wait for dependencies before starting work.
