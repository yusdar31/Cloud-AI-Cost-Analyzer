export const dynamic = "force-dynamic";
import { getDashboardData } from "../lib/api";
import { Sidebar } from "./components/Sidebar";
import { TopBar } from "./components/TopBar";
import { MetricCard } from "./components/MetricCard";
import { TrendChart } from "./components/TrendChart";
import { DonutChart } from "./components/DonutChart";
import { FindingsTable } from "./components/FindingsTable";
import { AiPanel } from "./components/AiPanel";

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
      <div style={{ fontSize: "3rem" }}>⚠️</div>
      <h2>Gagal Memuat Dashboard</h2>
      <p>Backend tidak dapat dihubungi. Pastikan Docker sudah berjalan dan backend dalam kondisi healthy.</p>
      <code>{message}</code>
    </div>
  );
}

export default async function HomePage() {
  try {
    const { overview, breakdown, findings, trends, recommendation } = await getDashboardData();

    const highCount = findings.filter((f) => f.severity === "HIGH").length;
    const deltaFooter =
      overview.delta_percent === 0
        ? "Sama dengan bulan lalu"
        : `${overview.delta_percent > 0 ? "+" : ""}${overview.delta_percent.toFixed(1)}% vs bulan lalu`;

    return (
      <main className="dashboard-shell">
        <Sidebar />

        <section className="dashboard-main">
          <TopBar lastUpdated={overview.summary_date} highFindingsCount={highCount} />

          {/* Overview */}
          <section id="overview" className="metric-row" aria-label="Ringkasan biaya">
            <MetricCard
              label="Total Biaya Bulan Ini"
              value={overview.total_cost}
              footer={deltaFooter}
              footerVariant={overview.delta_percent > 0 ? "danger" : "success"}
              icon={<WalletIcon />}
            />
            <MetricCard
              label="Prediksi Akhir Bulan"
              value={overview.forecast_cost}
              footer="Berdasarkan tren penggunaan saat ini"
              icon={<TrendUpIcon />}
            />
            <MetricCard
              label="Potensi Penghematan"
              value={overview.estimated_savings}
              footer={`Dari ${findings.length} rekomendasi aktif`}
              footerVariant="success"
              icon={<PiggyIcon />}
              iconVariant="highlight"
            />
          </section>

          {/* Cost Analysis */}
          <section id="cost-breakdown" className="dashboard-grid" aria-label="Analisa biaya">
            <article className="panel-card panel-chart">
              <TrendChart initialData={trends} />
            </article>
            <article className="panel-card">
              <DonutChart breakdown={breakdown} />
            </article>
          </section>

          {/* Optimization Findings */}
          <section id="findings" style={{ marginTop: "24px" }} aria-label="Temuan optimasi">
            <div className="section-head">
              <h3>Temuan Optimasi</h3>
              <span className="section-count">{findings.length} temuan</span>
            </div>
            <FindingsTable findings={findings} />
          </section>

          {/* AI Advisor */}
          <section id="ai-advisor" style={{ marginTop: "24px" }} aria-label="AI Advisor">
            <AiPanel initialRec={recommendation} findingsCount={findings.length} />
          </section>
        </section>
      </main>
    );
  } catch (error) {
    const msg = error instanceof Error ? error.message : "Unknown error";
    return <ErrorState message={msg} />;
  }
}
