"use client";

import type { Finding } from "../../lib/api";

type FindingsTableProps = {
  findings: Finding[];
};

function currency(v: number) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 0 }).format(v);
}

function compactName(s: string) {
  return s.replace(/^Amazon\s+/i, "").replace(/^AWS\s+/i, "").trim();
}

function EmptyState() {
  return (
    <div className="findings-empty">
      <div className="findings-empty-icon" aria-hidden="true">
        <svg viewBox="0 0 64 64" fill="none">
          <circle cx="32" cy="32" r="28" stroke="rgba(94,158,255,0.2)" strokeWidth="2" />
          <path d="M20 32c0-6.6 5.4-12 12-12s12 5.4 12 12-5.4 12-12 12-12-5.4-12-12Z" stroke="rgba(94,158,255,0.4)" strokeWidth="1.5" />
          <path d="M32 26v6l4 4" stroke="#5e9eff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="32" cy="20" r="1.5" fill="#5e9eff" />
        </svg>
      </div>
      <h4>Tidak Ada Temuan</h4>
      <p>Sistem tidak mendeteksi pemborosan sumber daya saat ini. Semua resource terlihat optimal!</p>
    </div>
  );
}

const SEVERITY_LABELS: Record<string, string> = {
  HIGH: "Kritis",
  MEDIUM: "Sedang",
  LOW: "Rendah",
};

export function FindingsTable({ findings }: FindingsTableProps) {
  if (!findings.length) return <EmptyState />;

  return (
    <div className="findings-table-wrap">
      <div className="findings-table-head">
        <span>Sumber Daya</span>
        <span>Masalah Terdeteksi</span>
        <span>Prioritas</span>
        <span>Estimasi Hemat/Bln</span>
      </div>

      <div className="findings-list">
        {findings.map((f, idx) => (
          <div
            className="finding-row"
            key={f.id}
            style={{ animationDelay: `${idx * 40}ms` }}
            role="row"
          >
            <div className="resource-cell">
              <strong>{f.resource_name || f.resource_id}</strong>
              <span>
                {compactName(f.service_name)} · {f.region}
              </span>
            </div>
            <div className="finding-title-cell">
              <span>{f.title}</span>
              {f.description && (
                <span className="finding-desc" title={f.description}>
                  {f.description.length > 80 ? f.description.slice(0, 80) + "…" : f.description}
                </span>
              )}
            </div>
            <div>
              <span className={`severity-pill severity-${f.severity.toLowerCase()}`}>
                {SEVERITY_LABELS[f.severity] ?? f.severity}
              </span>
            </div>
            <strong className="savings-value">{currency(f.monthly_savings)}</strong>
          </div>
        ))}
      </div>
    </div>
  );
}
