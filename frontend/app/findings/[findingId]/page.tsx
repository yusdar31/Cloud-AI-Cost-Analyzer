import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Sidebar } from "../../components/Sidebar";
import { getFindingById, getServerSessionUser } from "../../../lib/server-api";

type FindingDetailPageProps = {
  params: Promise<{
    findingId: string;
  }>;
};

const STATUS_LABELS: Record<string, string> = {
  open: "Open",
  acknowledged: "Acknowledged",
  in_progress: "In Progress",
  resolved: "Resolved",
};

function currency(value: number) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}

function formatDateTime(value: string) {
  return new Date(value).toLocaleString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function metadataEntries(metadata: Record<string, unknown>) {
  return Object.entries(metadata);
}

export default async function FindingDetailPage({ params }: FindingDetailPageProps) {
  const currentUser = await getServerSessionUser();
  if (!currentUser) {
    redirect("/");
  }

  const { findingId } = await params;
  const parsedId = Number(findingId);
  if (!Number.isFinite(parsedId)) {
    notFound();
  }

  let finding;
  try {
    finding = await getFindingById(parsedId);
  } catch {
    notFound();
  }

  return (
    <main className="dashboard-shell finding-page-shell">
      <Sidebar />

      <section className="dashboard-main">
        <header className="topbar">
          <div className="topbar-title-wrap">
            <p className="report-page-kicker">Resource workspace</p>
            <h1 className="topbar-title">Resource Detail</h1>
          </div>

          <div className="topbar-actions">
            <div className="topbar-pill topbar-pill-user">
              <span className="topbar-user-role">{currentUser.role}</span>
              <span>{currentUser.display_name}</span>
            </div>
            <Link href="/" className="topbar-pill topbar-pill-logout">
              Back to dashboard
            </Link>
          </div>
        </header>

        <div className="dashboard-content">
          <article className="panel-card finding-page-card">
            <div className="finding-page-head">
              <div>
                <p className="report-page-kicker">Optimization finding</p>
                <h1>{finding.title}</h1>
                <p className="report-page-meta">
                  Detected {formatDateTime(finding.detected_at)} in {finding.region}
                </p>
              </div>

              <div className="finding-page-head-pills">
                <span className={`severity-pill severity-${finding.severity.toLowerCase()}`}>{finding.severity}</span>
                <span className="topbar-pill">{STATUS_LABELS[finding.status] ?? finding.status}</span>
              </div>
            </div>

            <section className="finding-page-grid">
              <div className="finding-page-main">
                <div className="finding-page-stat-grid">
                  <div className="drawer-meta">
                    <span>Resource</span>
                    <strong>{finding.resource_name || finding.resource_id}</strong>
                  </div>
                  <div className="drawer-meta">
                    <span>Service</span>
                    <strong>{finding.service_name}</strong>
                  </div>
                  <div className="drawer-meta">
                    <span>Resource type</span>
                    <strong>{finding.resource_type}</strong>
                  </div>
                  <div className="drawer-meta">
                    <span>Monthly savings</span>
                    <strong>{currency(finding.monthly_savings)}</strong>
                  </div>
                </div>

                <div className="finding-page-section">
                  <span className="drawer-label">Description</span>
                  <p>{finding.description}</p>
                </div>

                <div className="finding-page-section">
                  <span className="drawer-label">Recommended action</span>
                  <p>{finding.recommendation}</p>
                </div>

                <div className="finding-page-section">
                  <span className="drawer-label">Activity timeline</span>
                  <div className="drawer-activity-list">
                    {finding.activities.length ? (
                      finding.activities.map((activity) => (
                        <div className="drawer-activity-item" key={activity.id}>
                          <p>{activity.message}</p>
                          <span>{formatDateTime(activity.created_at)}</span>
                        </div>
                      ))
                    ) : (
                      <p>No review activity yet for this resource.</p>
                    )}
                  </div>
                </div>
              </div>

              <aside className="finding-page-side">
                <div className="finding-page-side-card">
                  <span className="drawer-label">Remediation snapshot</span>
                  <div className="finding-page-side-list">
                    <div className="drawer-metadata-row">
                      <span>Status</span>
                      <strong>{STATUS_LABELS[finding.status] ?? finding.status}</strong>
                    </div>
                    <div className="drawer-metadata-row">
                      <span>Owner</span>
                      <strong>{finding.owner_name || "Unassigned"}</strong>
                    </div>
                    <div className="drawer-metadata-row">
                      <span>Resource ID</span>
                      <strong>{finding.resource_id}</strong>
                    </div>
                  </div>
                </div>

                <div className="finding-page-side-card">
                  <span className="drawer-label">Review notes</span>
                  <p>{finding.review_notes || "No review notes captured yet."}</p>
                </div>

                <div className="finding-page-side-card">
                  <span className="drawer-label">Resource metadata</span>
                  <div className="drawer-metadata">
                    {metadataEntries(finding.metadata_json).length ? (
                      metadataEntries(finding.metadata_json).map(([key, value]) => (
                        <div className="drawer-metadata-row" key={key}>
                          <span>{key}</span>
                          <strong>{String(value)}</strong>
                        </div>
                      ))
                    ) : (
                      <p>No additional metadata captured for this resource.</p>
                    )}
                  </div>
                </div>

                <div className="finding-page-link-row">
                  <Link href="/" className="report-back-link">
                    Return to dashboard
                  </Link>
                  <Link href="/activity?category=findings" className="report-export-link">
                    Open findings audit
                  </Link>
                </div>
              </aside>
            </section>
          </article>
        </div>
      </section>
    </main>
  );
}
