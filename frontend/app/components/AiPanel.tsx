"use client";

import { useState, useTransition } from "react";
import type { Recommendation } from "../../lib/api";

type AiPanelProps = {
  initialRec: Recommendation;
  findingsCount: number;
};

const BACKEND = process.env.NEXT_PUBLIC_BACKEND_ORIGIN ?? "http://localhost:8000";

type ExportState = "idle" | "loading" | "done" | "error";

function SparkIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M13 2 5 14h5l-1 8 8-12h-5l1-8Z" />
    </svg>
  );
}

function RefreshIcon({ spinning }: { spinning: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      style={{ animation: spinning ? "spin 1s linear infinite" : undefined }}
    >
      <path d="M3 12a9 9 0 0 1 15-6.7L21 8M3 12l3-2.7a9 9 0 0 0 15 6.7" />
    </svg>
  );
}

function DownloadIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
      <polyline points="7 10 12 15 17 10" />
      <line x1="12" y1="15" x2="12" y2="3" />
    </svg>
  );
}

export function AiPanel({ initialRec, findingsCount }: AiPanelProps) {
  const [rec, setRec] = useState<Recommendation>(initialRec);
  const [isPending, startTransition] = useTransition();
  const [refreshError, setRefreshError] = useState(false);
  const [exportStates, setExportStates] = useState<Record<string, ExportState>>({
    md: "idle", pdf: "idle", csv: "idle",
  });

  function refreshRec() {
    setRefreshError(false);
    startTransition(async () => {
      try {
        const res = await fetch(`${BACKEND}/api/v1/recommendations/refresh`, {
          method: "POST",
          cache: "no-store",
        });
        if (!res.ok) throw new Error();
        const data = await res.json();
        setRec(data);
      } catch {
        setRefreshError(true);
      }
    });
  }

  async function handleExport(format: "md" | "pdf" | "csv") {
    setExportStates((s) => ({ ...s, [format]: "loading" }));
    try {
      const res = await fetch(`${BACKEND}/api/v1/reports/export?format=${format}`);
      if (!res.ok) throw new Error();
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `cloudcost-report.${format}`;
      a.click();
      URL.revokeObjectURL(url);
      setExportStates((s) => ({ ...s, [format]: "done" }));
      setTimeout(() => setExportStates((s) => ({ ...s, [format]: "idle" })), 2500);
    } catch {
      setExportStates((s) => ({ ...s, [format]: "error" }));
      setTimeout(() => setExportStates((s) => ({ ...s, [format]: "idle" })), 2500);
    }
  }

  const recDate = new Date(rec.generated_at).toLocaleDateString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

  const exportLabels: Record<string, Record<ExportState, string>> = {
    md:  { idle: "Markdown", loading: "Mengunduh…", done: "✓ Terunduh!", error: "✕ Gagal" },
    pdf: { idle: "PDF",      loading: "Mengunduh…", done: "✓ Terunduh!", error: "✕ Gagal" },
    csv: { idle: "CSV",      loading: "Mengunduh…", done: "✓ Terunduh!", error: "✕ Gagal" },
  };

  return (
    <div className="ai-panel">
      <div className="ai-head">
        <div className="ai-icon-wrap">
          <SparkIcon />
        </div>
        <div className="ai-head-text">
          <h3>AI Advisor</h3>
          <p>Diperbarui {recDate}</p>
        </div>
        <button
          className="refresh-btn"
          onClick={refreshRec}
          disabled={isPending}
          aria-label="Perbarui rekomendasi AI"
          title="Perbarui rekomendasi AI"
        >
          <RefreshIcon spinning={isPending} />
          {isPending ? "Memproses…" : "Refresh"}
        </button>
      </div>

      {refreshError && (
        <div className="ai-error-banner" role="alert">
          Gagal memperbarui rekomendasi. Coba lagi.
        </div>
      )}

      <div className={`ai-body${isPending ? " ai-body-loading" : ""}`}>
        <p className="ai-summary">{rec.ai_summary}</p>

        {rec.top_opportunity && (
          <div className="ai-opportunity">
            <span className="ai-opportunity-badge">🎯 Peluang Terbaik</span>
            <p>{rec.top_opportunity}</p>
          </div>
        )}

        <div className="ai-stats">
          <div className="ai-stat">
            <span className="ai-stat-label">Rekomendasi Aktif</span>
            <strong>{findingsCount}</strong>
          </div>
        </div>
      </div>

      <div className="ai-exports">
        <span className="ai-exports-label">Ekspor Laporan</span>
        <div className="export-buttons">
          {(["md", "pdf", "csv"] as const).map((fmt) => (
            <button
              key={fmt}
              className={`export-btn export-${exportStates[fmt]}`}
              onClick={() => handleExport(fmt)}
              disabled={exportStates[fmt] === "loading"}
              aria-label={`Ekspor laporan sebagai ${fmt.toUpperCase()}`}
            >
              <DownloadIcon />
              {exportLabels[fmt][exportStates[fmt]]}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
