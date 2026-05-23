import Link from "next/link";
import { redirect } from "next/navigation";
import type { AuditEvent, SessionUser } from "../../lib/api";
import { getAuditActivities, getServerSessionUser } from "../../lib/server-api";
import { Sidebar } from "../components/Sidebar";

type ActivityPageProps = {
  searchParams?: Promise<{
    category?: string;
  }>;
};

const CATEGORY_OPTIONS = [
  { value: "all", label: "All activity" },
  { value: "findings", label: "Findings" },
  { value: "budget", label: "Budget" },
  { value: "reports", label: "Reports" },
  { value: "collector", label: "Collector" },
];

function formatDate(value: string) {
  return new Date(value).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function roleLabel(role: SessionUser["role"] | string) {
  return role.replace("_", " ");
}

function categoryLabel(category: string) {
  return CATEGORY_OPTIONS.find((option) => option.value === category)?.label ?? category;
}

function targetHref(activity: AuditEvent) {
  if (activity.target_path) return activity.target_path;
  return activity.target_type === "finding" ? "/#findings" : "/";
}

export default async function ActivityPage({ searchParams }: ActivityPageProps) {
  const currentUser = await getServerSessionUser();
  if (!currentUser) {
    redirect("/");
  }

  const resolvedSearchParams = searchParams ? await searchParams : {};
  const activeCategory = resolvedSearchParams.category && resolvedSearchParams.category !== "all" ? resolvedSearchParams.category : undefined;
  const activities = await getAuditActivities(activeCategory);

  return (
    <main className="dashboard-shell activity-shell">
      <Sidebar />

      <section className="dashboard-main">
        <header className="topbar">
          <div className="topbar-title-wrap">
            <p className="report-page-kicker">Workspace history</p>
            <h1 className="topbar-title">Global Activity Feed</h1>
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
          <section className="panel-card activity-panel" id="activity-feed">
            <div className="section-head">
              <div>
                <h3>Audit Timeline</h3>
                <p className="activity-subtitle">Track reviews, budget changes, report refreshes, and collector runs in one place.</p>
              </div>
              <span className="alert-center-count">{activities.length} events</span>
            </div>

            <div className="activity-filter-row">
              {CATEGORY_OPTIONS.map((option) => {
                const isActive = (activeCategory ?? "all") === option.value;
                const href = option.value === "all" ? "/activity" : `/activity?category=${option.value}`;
                return (
                  <Link key={option.value} href={href} className={`activity-filter-chip${isActive ? " active" : ""}`}>
                    {option.label}
                  </Link>
                );
              })}
            </div>

            <div className="activity-feed">
              {activities.length ? (
                activities.map((activity) => (
                  <article key={activity.id} className="activity-item">
                    <div className="activity-item-line" aria-hidden="true" />
                    <div className={`activity-item-dot activity-dot-${activity.category}`} aria-hidden="true" />

                    <div className="activity-item-body">
                      <div className="activity-item-head">
                        <div className="activity-head-main">
                          <span className="activity-category-pill">{categoryLabel(activity.category)}</span>
                          <strong>{activity.message}</strong>
                        </div>
                        <time>{formatDate(activity.created_at)}</time>
                      </div>

                      <div className="activity-item-meta">
                        <span>
                          {activity.actor_name} · {roleLabel(activity.actor_role)}
                        </span>
                        <span>{activity.target_type}: {activity.target_label || "Workspace"}</span>
                      </div>

                      <div className="activity-item-actions">
                        <Link href={targetHref(activity)} className="panel-link">
                          Open target
                        </Link>
                      </div>
                    </div>
                  </article>
                ))
              ) : (
                <div className="findings-empty">
                  <h4>No activity yet for this filter</h4>
                  <p>Try another category, or make a review or budget change to generate the first audit events.</p>
                </div>
              )}
            </div>
          </section>
        </div>
      </section>
    </main>
  );
}
