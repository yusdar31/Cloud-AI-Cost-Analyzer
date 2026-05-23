"use client";

import type { Finding, TrendPoint } from "../../lib/api";

type AlertCenterProps = {
  summaryDate: string;
  totalCost: number;
  forecastCost: number;
  openCount: number;
  findings: Finding[];
  trends: TrendPoint[];
  budgetTarget: number;
};

type AlertItem = {
  title: string;
  body: string;
  tone: "high" | "medium" | "low";
  action: {
    q?: string;
    severity?: "ALL" | "HIGH" | "MEDIUM" | "LOW";
    status?: "ALL" | "open" | "acknowledged" | "in_progress" | "resolved";
    service?: string;
    sortBy?: "savings" | "detected_at" | "severity" | "title";
    sortOrder?: "asc" | "desc";
  };
};

function buildAlerts({
  summaryDate,
  totalCost,
  forecastCost,
  openCount,
  findings,
  trends,
  budgetTarget,
}: AlertCenterProps): AlertItem[] {
  const alerts: AlertItem[] = [];
  const summary = new Date(summaryDate);
  const daysInMonth = new Date(Date.UTC(summary.getUTCFullYear(), summary.getUTCMonth() + 1, 0)).getUTCDate();
  const elapsedRatio = Math.min(Math.max(summary.getUTCDate() / daysInMonth, 0), 1);
  const expectedSpend = forecastCost * elapsedRatio;
  const paceVariance = totalCost - expectedSpend;
  const highSeverityOpen = findings.filter((finding) => finding.status !== "resolved" && finding.severity === "HIGH");
  const unassignedOpen = findings.filter((finding) => finding.status !== "resolved" && !finding.owner_name.trim());
  const topSavings = [...findings].sort((left, right) => right.monthly_savings - left.monthly_savings)[0];
  const trendValues = trends.map((point) => point.total_cost);
  const previousAverage =
    trendValues.length > 1 ? trendValues.slice(0, -1).reduce((sum, value) => sum + value, 0) / (trendValues.length - 1) : 0;
  const latestValue = trendValues.at(-1) ?? 0;

  if (budgetTarget > 0 && forecastCost > budgetTarget) {
    alerts.push({
      title: "Forecast is above monthly budget",
      body: `Current forecast is ${(forecastCost - budgetTarget).toFixed(0)} dollars above the budget target for this month.`,
      tone: "high",
      action: { status: "open", sortBy: "savings", sortOrder: "desc" },
    });
  }

  if (paceVariance > 25) {
    alerts.push({
      title: "Spend pace is running hot",
      body: `Current spend is ${paceVariance.toFixed(0)} dollars above the expected pace for this point in the month.`,
      tone: "high",
      action: { status: "open", sortBy: "detected_at", sortOrder: "desc" },
    });
  }

  if (highSeverityOpen.length) {
    alerts.push({
      title: `${highSeverityOpen.length} high-severity findings need attention`,
      body: "These items should be reviewed first because they carry the largest operational waste or risk.",
      tone: "high",
      action: { severity: "HIGH", status: "open", sortBy: "savings", sortOrder: "desc" },
    });
  }

  if (unassignedOpen.length) {
    alerts.push({
      title: `${unassignedOpen.length} open findings have no owner`,
      body: "Assigning owners will make the review workflow much easier to track and close.",
      tone: "medium",
      action: { status: "open", sortBy: "severity", sortOrder: "asc" },
    });
  }

  if (topSavings) {
    alerts.push({
      title: `Top savings opportunity: ${topSavings.title}`,
      body: `${topSavings.service_name} can recover about ${topSavings.monthly_savings.toFixed(0)} dollars per month on ${topSavings.resource_name || topSavings.resource_id}.`,
      tone: "medium",
      action: { service: topSavings.service_name, status: "open", sortBy: "savings", sortOrder: "desc" },
    });
  }

  if (previousAverage > 0 && latestValue > previousAverage * 1.25) {
    alerts.push({
      title: "Recent trend spike detected",
      body: "The latest daily cost point is materially above the recent average and may need a quick root-cause check.",
      tone: "medium",
      action: { status: "open", sortBy: "detected_at", sortOrder: "desc" },
    });
  }

  if (!alerts.length) {
    alerts.push({
      title: "Cost posture looks stable",
      body: `There are ${openCount} open findings, and the current spend pace is within the expected range.`,
      tone: "low",
      action: { status: "open", sortBy: "savings", sortOrder: "desc" },
    });
  }

  return alerts.slice(0, 4);
}

export function AlertCenter(props: AlertCenterProps) {
  const alerts = buildAlerts(props);

  function applyAlert(alert: AlertItem) {
    window.dispatchEvent(new CustomEvent("apply-findings-filter", { detail: alert.action }));
  }

  return (
    <div className="alert-center">
      <div className="section-head">
        <h3>Alert Center</h3>
        <span className="alert-center-count">{alerts.length} active</span>
      </div>

      <div className="alert-center-list">
        {alerts.map((alert, index) => (
          <button
            type="button"
            key={`${alert.title}-${index}`}
            className={`alert-card alert-card-${alert.tone}`}
            onClick={() => applyAlert(alert)}
          >
            <div className="alert-card-top">
              <span className={`alert-dot alert-dot-${alert.tone}`} />
              <strong>{alert.title}</strong>
            </div>
            <p>{alert.body}</p>
          </button>
        ))}
      </div>
    </div>
  );
}
