export const dynamic = "force-dynamic";

import { getDashboardData, getServerSessionUser } from "../lib/server-api";
import { AlertCenter } from "./components/AlertCenter";
import { AiPanel } from "./components/AiPanel";
import { FindingsTable } from "./components/FindingsTable";
import { LoginShell } from "./components/LoginShell";
import { MetricCard } from "./components/MetricCard";
import { ServiceSpendList } from "./components/ServiceSpendList";
import { Sidebar } from "./components/Sidebar";
import { SpendRunway } from "./components/SpendRunway";
import { TopBar } from "./components/TopBar";
import { TrendChart } from "./components/TrendChart";

function WalletIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M20 12V8H6a2 2 0 0 1-2-2c0-1.1.9-2 2-2h12v4" />
      <path d="M4 6v12a2 2 0 0 0 2 2h14v-4" />
      <path d="M18 12a2 2 0 0 0-2 2c0 1.1.9 2 2 2h4v-4h-4z" />
    </svg>
  );
}

function TrendUpIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="22 7 13.5 15.5 8.5 10.5 2 17" />
      <polyline points="16 7 22 7 22 13" />
    </svg>
  );
}

function PiggyIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M19 5c-1.5 0-2.8.4-3.9 1H5a7 7 0 1 0 7 7v-1h3c1.7 0 3-1.3 3-3h1c.6 0 1-.4 1-1V6c0-.6-.4-1-1-1h-.1Z" />
      <path d="M3 12H2M8 18.5 7 22M14 18.5l1 3" />
    </svg>
  );
}

function ErrorState({ message }: { message: string }) {
  return (
    <div className="error-shell">
      <div className="error-mark" aria-hidden="true">
        !
      </div>
      <h2>Dashboard failed to load</h2>
      <p>The frontend could not reach the backend service. Make sure Docker is running and the API is healthy.</p>
      <code>{message}</code>
    </div>
  );
}

export default async function HomePage() {
  try {
    const currentUser = await getServerSessionUser();
    if (!currentUser) {
      return <LoginShell />;
    }

    const { overview, breakdown, findings, trends, recommendation, reports, budget, users } = await getDashboardData();

    const pendingReviews = findings.open_count;
    const currentDate = new Date(overview.summary_date);
    const daysInMonth = new Date(Date.UTC(currentDate.getUTCFullYear(), currentDate.getUTCMonth() + 1, 0)).getUTCDate();
    const elapsedRatio = Math.min(Math.max(currentDate.getUTCDate() / daysInMonth, 0), 1);
    const expectedSpendByNow = overview.forecast_cost * elapsedRatio;
    const paceDeltaPercent = expectedSpendByNow > 0 ? ((overview.total_cost - expectedSpendByNow) / expectedSpendByNow) * 100 : 0;
    const deltaFooter =
      overview.delta_percent === 0
        ? "No change from last month"
        : `${overview.delta_percent > 0 ? "+" : ""}${overview.delta_percent.toFixed(1)}% vs last month`;
    const forecastFooter =
      paceDeltaPercent === 0
        ? "Exactly on forecast pace"
        : `${paceDeltaPercent > 0 ? "+" : ""}${paceDeltaPercent.toFixed(1)}% vs expected spend pace`;

    return (
      <main className="dashboard-shell" id="dashboard-top">
        <Sidebar />

        <section className="dashboard-main">
          <TopBar lastUpdated={overview.summary_date} pendingReviews={pendingReviews} currentUser={currentUser} />

          <div className="dashboard-content">
            <section id="overview" className="metric-row" aria-label="Spend overview">
              <MetricCard
                label="AWS MTD Spend"
                value={overview.total_cost}
                footer={deltaFooter}
                footerVariant={overview.delta_percent > 0 ? "danger" : "success"}
                icon={<WalletIcon />}
              />
              <MetricCard
                label="Projected Month-End Forecast"
                value={overview.forecast_cost}
                footer={forecastFooter}
                footerVariant={paceDeltaPercent > 0 ? "danger" : "success"}
                icon={<TrendUpIcon />}
              />
              <MetricCard
                label="Estimated Monthly Savings"
                value={overview.estimated_savings}
                footer={`Across ${findings.total} resources`}
                icon={<PiggyIcon />}
                iconVariant="highlight"
                valueVariant="accent"
              />
            </section>

            <section id="cost-breakdown" className="chart-section" aria-label="Cost trends">
              <article className="panel-card panel-chart">
                <TrendChart initialData={trends} />
              </article>
            </section>

            <section className="dashboard-signals-grid" aria-label="Runway and alerts">
              <article className="panel-card panel-runway">
                <SpendRunway
                  summaryDate={overview.summary_date}
                  totalCost={overview.total_cost}
                  forecastCost={overview.forecast_cost}
                  estimatedSavings={overview.estimated_savings}
                  initialBudget={budget}
                  currentUser={currentUser}
                />
              </article>

              <article className="panel-card panel-alerts">
                <AlertCenter
                  summaryDate={overview.summary_date}
                  totalCost={overview.total_cost}
                  forecastCost={overview.forecast_cost}
                  openCount={findings.open_count}
                  findings={findings.items}
                  trends={trends}
                  budgetTarget={overview.budget_target}
                />
              </article>
            </section>

            <section className="dashboard-bottom-grid" aria-label="Service spend, findings, and AI advisor">
              <div className="dashboard-side-stack">
                <article className="panel-card panel-services">
                  <ServiceSpendList breakdown={breakdown} />
                </article>

                <section id="ai-advisor" className="advisor-section" aria-label="AI advisor">
                  <AiPanel
                    initialRec={recommendation}
                    initialReports={reports}
                    findingsCount={findings.total}
                    currentUserRole={currentUser.role}
                  />
                </section>
              </div>

              <article id="findings" className="panel-card panel-findings">
                <div className="section-head">
                  <h3>Optimization Findings</h3>
                  <span className="section-menu" aria-hidden="true">
                    ...
                  </span>
                </div>
                <FindingsTable initialData={findings} currentUserRole={currentUser.role} users={users} />
              </article>
            </section>
          </div>
        </section>
      </main>
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    return <ErrorState message={message} />;
  }
}
