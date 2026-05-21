# Product Requirements Document
## CloudCost AI Advisor
### AI-Powered AWS FinOps Optimization Platform

- Document Version: `v1.0`
- Status: `Draft`
- Date: `May 2026`
- Author: `Yusuf - Cloud/DevOps Engineer`
- Project Type: `Portfolio Project - FinOps / AI Automation`

## 1. Executive Summary

CloudCost AI Advisor is an AI-powered FinOps platform designed to help Cloud Engineers, DevOps Engineers, and organizations monitor, analyze, and optimize Amazon Web Services cloud cost automatically and continuously.

The platform integrates AWS Cost Explorer, CloudWatch Metrics, OpenClaw AI Agent workflows, and a large language model to turn complex AWS billing data into actionable recommendations with concrete savings estimates.

CloudCost AI Advisor is built as a portfolio project that demonstrates AWS cost optimization, FinOps thinking, AI automation, Terraform, Docker, and full-stack development skills.

## 2. Problem Statement

Many AWS users experience significant cloud cost waste because monitoring and analysis mechanisms are either weak or missing entirely. Common issues include:

- Idle EC2 instances that keep running even when utilization is below 5%.
- Unattached EBS volumes that continue to incur charges.
- Old snapshots older than 90 days with no clear retention reason.
- NAT Gateway processing costs that grow without visibility.
- S3 buckets without lifecycle policies, causing unnecessary storage spend.
- RDS instances that are overprovisioned relative to actual demand.
- No near-real-time cost anomaly detection workflow.

AWS provides native billing dashboards, but identifying optimization opportunities still requires time, deep technical knowledge, and consistent operational discipline. Many teams do not have a dedicated FinOps function to manage this continuously.

## 3. Goals and Objectives

### 3.1 Business Goals

- Reduce cloud waste significantly and measurably.
- Accelerate cost review from a manual workflow to an automated one.
- Support FinOps practices inside the organization.
- Provide full visibility into AWS spend.

### 3.2 Product Objectives

1. Collect and aggregate cost data from AWS Cost Explorer automatically.
2. Identify inefficient resources through rule-based and AI-driven analysis.
3. Generate natural-language optimization recommendations that are easy to understand.
4. Present insights in a professional and interactive web dashboard.
5. Send alerts and daily summaries to Telegram.
6. Preserve historical reports for trend tracking and retrospective analysis.

## 4. Scope

### 4.1 In Scope (MVP)

- AWS Cost Explorer integration for billing retrieval
- CloudWatch Metrics integration for utilization monitoring
- AI-powered analysis using OpenClaw AI Agent workflows and GPT
- Interactive web dashboard using Next.js and React
- REST API backend using FastAPI
- Telegram notification and alerting
- PostgreSQL for historical data storage
- Docker Compose deployment
- Terraform IaC for IAM roles, budgets, and alarms

### 4.2 Out of Scope (MVP)

- Multi-cloud support such as GCP or Azure
- Automated remediation like auto-stop or auto-terminate
- Reserved Instance and Savings Plan advisory
- Multi-account AWS support
- Mobile application

## 5. User Personas

| Persona | Role | Pain Point | Goal |
| --- | --- | --- | --- |
| Cloud Engineer | Manages AWS infrastructure | Limited visibility into cost by resource | Identify waste quickly |
| DevOps Engineer | Owns delivery and infrastructure operations | Manual cost review is time-consuming | Automate cost review as part of operations |
| Solutions Architect | Designs cloud architectures | Hard to justify cost to stakeholders | Produce clear and actionable cost reports |
| FinOps Team / Manager | Owns budget governance | Billing data is difficult to interpret | Operate a centralized and near-real-time FinOps dashboard |

## 6. Functional Requirements

### 6.1 Data Collection

- The system must collect AWS cost data from AWS Cost Explorer on a scheduled daily cadence.
- The system must collect CloudWatch metrics for EC2 CPU utilization, network throughput, and disk I/O.
- The system must collect inventory for EC2, EBS, S3, RDS, NAT Gateway, and snapshots.
- Data collection must run in read-only mode with IAM least privilege.

### 6.2 Cost Analysis Engine

- Detect EC2 instances with CPU utilization below 5% for 7 consecutive days.
- Identify EBS volumes that are unattached to any instance.
- Detect snapshots older than 90 days.
- Analyze S3 buckets with no lifecycle policy.
- Detect cost anomalies against a 30-day historical baseline.
- Estimate monthly savings for every finding.

### 6.3 AI Recommendation Engine

- OpenClaw AI Agent workflows should orchestrate the analysis flow.
- Findings should be sent to GPT to produce natural-language recommendations.
- Recommendations should include the problem description, suggested action, and estimated savings.
- All recommendations must be stored in the database for historical reference.

### 6.4 Web Dashboard

- Display current month spend and end-of-month forecast.
- Display cost breakdown per AWS service in charts.
- Display optimization findings with severity and estimated savings.
- Display an AI recommendation panel in natural language.
- Display daily and monthly historical trends.
- Support export to Markdown, PDF, and CSV.

### 6.5 Notification System

- Send a daily summary to a configured Telegram channel.
- Send alerts when cost spikes exceed the configured threshold.
- Telegram messages must include current spend, forecast, potential savings, and top findings.

## 7. Non-Functional Requirements

| Category | Requirement | Detail |
| --- | --- | --- |
| Performance | Response Time | API response under 2 seconds for standard queries; AI analysis under 30 seconds |
| Security | IAM Least Privilege | Read-only permissions only; no destructive actions |
| Security | Credential Management | Credentials stored in environment variables or IAM roles; never hardcoded |
| Reliability | Uptime | 99% uptime target for dashboard and API |
| Reliability | Error Handling | Every AWS API call must include retry logic and error logging |
| Scalability | Data Volume | Handle 12 months of historical data without major degradation |
| Maintainability | Containerization | All components must run in containers |
| Observability | Logging | Structured logging with configurable log levels |

## 8. Technical Architecture

### 8.1 Stack Overview

| Layer | Technology | Notes |
| --- | --- | --- |
| Cloud Provider | Amazon Web Services | Cost Explorer, CloudWatch, EC2, S3, RDS, EBS APIs |
| IaC | Terraform | IAM roles, budget alarms, CloudWatch alarms |
| AI Agent | OpenClaw AI workflows | Workflow orchestration and agentic analysis |
| LLM | GPT-5 | Natural-language recommendation generation |
| Backend | FastAPI (Python) | REST API, business logic, data processing |
| Frontend | Next.js + React | Interactive dashboard |
| Database | PostgreSQL | Cost history, findings, reports |
| Notification | Telegram Bot API | Daily digests and spike alerts |
| Container | Docker + Docker Compose | Full application containerization |
| CI/CD | GitHub Actions | Automated validation and deployment pipeline |

### 8.2 System Flow

1. AWS Cost Explorer, CloudWatch, and resource APIs provide billing and utilization data.
2. The collector processes and stores the data in PostgreSQL.
3. OpenClaw AI workflows run FinOps analysis logic.
4. Findings are sent to GPT to generate natural-language recommendations.
5. FastAPI exposes summaries, findings, reports, and exports via REST endpoints.
6. The Next.js dashboard consumes the API and renders insights visually.
7. Telegram notifications send daily digests and cost spike alerts.

### 8.3 IAM Permissions (Read-Only)

- `ce:GetCostAndUsage`
- `ce:GetCostForecast`
- `cloudwatch:GetMetricData`
- `ec2:Describe*`
- `rds:Describe*`
- `s3:ListAllMyBuckets`

## 9. Database Schema

| Table | Field | Description |
| --- | --- | --- |
| `cost_summary` | `summary_date` | Date of the collected summary |
|  | `total_cost` | Current AWS spend in USD |
|  | `forecast_cost` | End-of-month forecast in USD |
|  | `estimated_savings` | Total identified monthly savings |
| `findings` | `resource_id` | AWS resource identifier such as `i-0123456789` |
|  | `resource_type` | Resource category such as EC2, EBS, S3, RDS, Snapshot |
|  | `severity` | `HIGH`, `MEDIUM`, or `LOW` |
|  | `monthly_savings` | Estimated savings in USD |
|  | `recommendation` | Actionable recommendation text |
| `reports` | `generated_at` | Report creation timestamp |
|  | `ai_summary` | Natural-language AI summary |

## 10. Feature Modules

### 10.1 Cost Overview Module

- Show current month spend in USD.
- Show projected end-of-month spend.
- Show percentage delta compared with the previous month.

### 10.2 Cost Breakdown Module

- Show service-level cost across EC2, S3, RDS, NAT Gateway, EBS, and CloudWatch.
- Use interactive chart visualizations.
- Support date-range filtering.

### 10.3 Optimization Findings Module

- List resources that can be optimized with savings estimates.
- Sort findings from `HIGH` to `LOW`.
- Support detailed finding views with resource metadata and recommendations.

### 10.4 AI Recommendation Panel

- Show a narrative summary of optimization opportunities.
- Highlight the highest-value savings opportunity.
- Provide a refresh action to regenerate recommendations.

### 10.5 Historical Trends Module

- Show daily cost trends for the latest 30 days.
- Show monthly cost trends for the latest 12 months.
- Annotate cost anomalies where possible.

### 10.6 Report Export

- Export to Markdown for technical documentation.
- Export to PDF for stakeholder presentations.
- Export to CSV for further analysis.

## 11. Milestones and Roadmap

| Phase | Milestone | Deliverable | Target |
| --- | --- | --- | --- |
| MVP | Data Layer | Cost Explorer, CloudWatch integration, PostgreSQL schema | Month 1 |
| MVP | AI Engine | OpenClaw workflow plus GPT recommendation pipeline | Month 1 |
| MVP | Dashboard | Next.js dashboard with the 5 main modules | Month 2 |
| MVP | Notifications | Telegram bot integration and alerting | Month 2 |
| MVP | IaC | Terraform modules for IAM, budgets, alarms | Month 2 |
| Phase 2 | Multi-account | Support multiple AWS accounts in one dashboard | Month 3-4 |
| Phase 2 | Anomaly Detection | Stronger ML-based anomaly detection | Month 3-4 |
| Phase 3 | Auto Remediation | Approval-based stop and resize automation | Month 5-6 |
| Phase 3 | RI Advisor | Reserved Instance and Savings Plan recommendations | Month 5-6 |

## 12. Success Metrics

### 12.1 Technical KPIs

- Dashboard first load under 3 seconds
- AI recommendation generation under 30 seconds
- Data collection succeeds for 7 consecutive days without errors
- Zero credential exposure incidents

### 12.2 Business KPIs

- At least 5 optimization findings identified in the demo environment
- More than `$100/month` in identified savings within the demo environment
- Telegram daily digest sent successfully at `08:00 WIB`
- Dashboard can be demonstrated live to recruiters or stakeholders

## 13. Repository Structure

| Path | Description |
| --- | --- |
| `frontend/` | Next.js dashboard with React components and API integration |
| `backend/` | FastAPI REST API, services, models, and collectors |
| `agents/` | OpenClaw-inspired workflow orchestration and Telegram jobs |
| `terraform/` | IaC modules for IAM, budgets, and CloudWatch alarms |
| `reports/` | Generated report output directory |
| `prompts/` | Prompt templates for GPT recommendations |
| `docs/` | Technical docs, architecture, setup guides |
| `.github/workflows/` | CI/CD workflow definitions |
| `docker-compose.yml` | Multi-container deployment configuration |

## 14. Risks and Mitigations

| Risk | Severity | Mitigation | Owner |
| --- | --- | --- | --- |
| Cost Explorer API cost | Low | Limit polling frequency and cache results in PostgreSQL | Backend |
| GPT rate limits or downtime | Medium | Retry logic and rule-based fallback recommendations | AI Workflow |
| IAM credential exposure | High | Environment variables, `.gitignore`, and secret scanning | Security |
| Scope creep delaying MVP | Medium | Freeze MVP scope and backlog Phase 2 work | Project Owner |
| Cost Explorer data lag | Low | Show last-updated timestamp in the dashboard | Frontend |

## 15. Portfolio and Career Relevance

This project is designed to maximize portfolio value for a Cloud/DevOps engineering transition. It demonstrates:

| Domain | Demonstrated Capability |
| --- | --- |
| AWS | Cost Explorer, CloudWatch, IAM, EC2, S3, RDS, EBS API integration |
| FinOps | Cost optimization methodology, savings identification, reporting |
| Terraform / IaC | IAM, budget, and alarm provisioning with modular structure |
| AI Integration | OpenClaw-style workflows, LLM integration, prompt engineering |
| Backend Engineering | FastAPI, REST design, PostgreSQL, data modeling |
| Frontend Engineering | Next.js, React, dashboard UX, data visualization |
| DevOps Practices | Docker, Docker Compose, GitHub Actions |
| System Design | Event-driven collection and multi-service integration patterns |

### LinkedIn Description

Built an AI-powered AWS FinOps dashboard that automatically analyzes AWS Cost Explorer and CloudWatch data to identify optimization opportunities such as idle EC2 instances, unattached EBS volumes, and inefficient NAT Gateway usage. The platform provides a web dashboard, Telegram alerts, and AI-generated recommendations with estimated monthly savings.

## Appendix: Sample Telegram Report

```text
AWS Daily Cost Optimization Report

Current Month Spend:   $425
Forecast End of Month: $612
Potential Savings:     $147/month

Findings:
* Stop idle EC2 i-0123456789 -> save $48
* Delete unattached EBS vol-0abc123 -> save $20
* Transition S3 logs to Glacier -> save $14
* Review NAT Gateway usage -> save $65
```
