from datetime import date, datetime, timedelta


def dashboard_seed() -> dict:
    today = date.today()
    summaries = []
    for offset in range(29, -1, -1):
        day = today - timedelta(days=offset)
        daily_cost = 13.5 + ((30 - offset) * 0.9)
        daily_savings = 2.8 + ((offset % 5) * 0.6)
        summaries.append(
            {
                "summary_date": day,
                "total_cost": round(daily_cost, 2),
                "forecast_cost": round(540 + (day.day % 7) * 12.3, 2),
                "estimated_savings": round(daily_savings, 2),
            }
        )

    breakdown = [
        {"service_name": "EC2", "amount": 186.40},
        {"service_name": "RDS", "amount": 102.15},
        {"service_name": "S3", "amount": 44.90},
        {"service_name": "NAT Gateway", "amount": 88.25},
        {"service_name": "EBS", "amount": 57.70},
        {"service_name": "CloudWatch", "amount": 12.10},
    ]

    now = datetime.utcnow()
    findings = [
        {
            "service_name": "Amazon EC2",
            "resource_id": "i-0123456789abcdef0",
            "resource_name": "finops-batch-dev-01",
            "resource_type": "EC2",
            "region": "ap-southeast-1",
            "severity": "HIGH",
            "title": "Idle EC2 instance detected",
            "monthly_savings": 48.00,
            "description": "CPU utilization remained below 5% for 7 consecutive days.",
            "recommendation": "Stop the instance during non-business hours or downsize to a smaller family.",
            "status": "open",
            "metadata_json": {"avg_cpu_percent": 2.1, "environment": "dev"},
            "detected_at": now,
        },
        {
            "service_name": "Amazon EBS",
            "resource_id": "vol-0abc123def456",
            "resource_name": "jenkins-cache-volume",
            "resource_type": "EBS",
            "region": "ap-southeast-1",
            "severity": "MEDIUM",
            "title": "Unattached EBS volume",
            "monthly_savings": 20.00,
            "description": "The volume is not attached to any running instance.",
            "recommendation": "Snapshot the volume if needed, then delete it to stop storage charges.",
            "status": "open",
            "metadata_json": {"size_gib": 100, "state": "available"},
            "detected_at": now,
        },
        {
            "service_name": "NAT Gateway",
            "resource_id": "nat-0987654321fedcba",
            "resource_name": "prod-egress-nat",
            "resource_type": "NAT Gateway",
            "region": "ap-southeast-1",
            "severity": "HIGH",
            "title": "NAT Gateway cost spike",
            "monthly_savings": 65.00,
            "description": "Daily processed data is materially above the 30-day baseline.",
            "recommendation": "Review egress paths, add VPC endpoints, and move batch traffic off the NAT Gateway.",
            "status": "open",
            "metadata_json": {"baseline_usd": 1.9, "current_usd": 4.7},
            "detected_at": now,
        },
        {
            "service_name": "Amazon RDS",
            "resource_id": "payments-db-prod",
            "resource_name": "payments-db-prod",
            "resource_type": "RDS",
            "region": "ap-southeast-1",
            "severity": "MEDIUM",
            "title": "Potentially overprovisioned RDS instance",
            "monthly_savings": 31.00,
            "description": "Average CPU utilization remained low compared to provisioned database capacity.",
            "recommendation": "Review instance class sizing and consider moving non-peak workloads to a smaller class.",
            "status": "open",
            "metadata_json": {"instance_class": "db.t3.medium", "avg_cpu_percent": 9.4},
            "detected_at": now,
        },
        {
            "service_name": "Amazon EBS Snapshot",
            "resource_id": "snapshot-0f00ba12",
            "resource_name": "orders-db-snapshot-2026-01-05",
            "resource_type": "Snapshot",
            "region": "ap-southeast-1",
            "severity": "LOW",
            "title": "Old snapshot retained beyond 90 days",
            "monthly_savings": 14.00,
            "description": "The snapshot is older than the retention target and no restore dependency is tagged.",
            "recommendation": "Review retention ownership and prune the snapshot if no recovery need remains.",
            "status": "open",
            "metadata_json": {"age_days": 134},
            "detected_at": now,
        },
    ]

    summaries[-1]["estimated_savings"] = round(sum(item["monthly_savings"] for item in findings), 2)

    return {"summaries": summaries, "breakdown": breakdown, "findings": findings}
