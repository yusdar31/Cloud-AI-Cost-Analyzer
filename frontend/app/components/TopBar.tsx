"use client";

type TopBarProps = {
  lastUpdated: string;
  highFindingsCount: number;
};

function BellIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
      <path d="M13.73 21a2 2 0 0 1-3.46 0" />
    </svg>
  );
}

function CalendarIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="3" y="4" width="18" height="18" rx="2" />
      <path d="M16 2v4M8 2v4M3 10h18" />
    </svg>
  );
}

export function TopBar({ lastUpdated, highFindingsCount }: TopBarProps) {
  const date = new Date(lastUpdated);
  const formatted = date.toLocaleDateString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });

  return (
    <header className="topbar">
      <div className="topbar-title-wrap">
        <h2 className="topbar-title">FinOps Dashboard</h2>
        <span className="topbar-subtitle">AWS Cost Intelligence & Optimization</span>
      </div>

      <div className="topbar-meta">
        <div className="meta-item">
          <CalendarIcon />
          <div className="meta-stack">
            <span className="meta-label">Data Periode</span>
            <strong>{formatted}</strong>
          </div>
        </div>

        <div className="meta-divider" aria-hidden="true" />

        <div className="sync-pill">
          <span className="sync-dot" aria-hidden="true" />
          <div className="meta-stack">
            <span className="meta-label">Status</span>
            <strong>Aktif</strong>
          </div>
        </div>

        <div className="meta-divider" aria-hidden="true" />

        <div className="notif-wrap">
          <button className="icon-button" aria-label={`${highFindingsCount} notifikasi temuan kritis`}>
            <BellIcon />
          </button>
          {highFindingsCount > 0 && (
            <span className="notif-badge" aria-live="polite">
              {highFindingsCount}
            </span>
          )}
        </div>

        <div className="profile-badge" aria-label="AI Agent">
          AI
        </div>
      </div>
    </header>
  );
}
