import boto3
from datetime import date, timedelta
import os

today = date.today()
month_start = today.replace(day=1)
print(f"Querying from {month_start.isoformat()} to {(today + timedelta(days=1)).isoformat()}")

ce = boto3.client('ce', region_name='ap-southeast-1')

try:
    response = ce.get_cost_and_usage(
        TimePeriod={"Start": month_start.isoformat(), "End": (today + timedelta(days=1)).isoformat()},
        Granularity="MONTHLY",
        Metrics=["UnblendedCost"],
        GroupBy=[{"Type": "DIMENSION", "Key": "SERVICE"}],
    )
    print(response)
except Exception as e:
    print(e)
