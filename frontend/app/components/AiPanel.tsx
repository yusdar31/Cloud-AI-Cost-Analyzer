"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { MarkdownContent } from "./MarkdownContent";
import type { Recommendation, ReportHistoryItem } from "../../lib/api";

type AiPanelProps = {
  initialRec: Recommendation;
  initialReports: ReportHistoryItem[];
  findingsCount: number;
  currentUserRole?: "admin" | "reviewer" | "viewer";
};

type ExportState = "idle" | "loading" | "done" | "error";

const BACKEND = process.env.NEXT_PUBLIC_BACKEND_ORIGIN ?? "http://localhost:8000";

function RefreshIcon({ spinning }: { spinning: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      style={{ animation: spinning ? "spin 1s linear infinite" : undefined }}
    >
      <path d="M3 12a9 9 0 0 1 15-6.7L21 8" />
      <path d="M21 3v5h-5" />
      <path d="M21 12a9 9 0 0 1-15 6.7L3 16" />
      <path d="M3 21v-5h5" />
    </svg>
  );
}

function DownloadIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 3v11" />
      <path d="m7 10 5 5 5-5" />
      <path d="M4 19h16" />
    </svg>
  );
}

function formatDateLabel(value: string) {
  return new Date(value).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function AiPanel({ initialRec, initialReports, findingsCount, currentUserRole = "viewer" }: AiPanelProps) {
  const [recommendation, setRecommendation] = useState<Recommendation>(initialRec);
  const [reports, setReports] = useState<ReportHistoryItem[]>(initialReports);
  const [isPending, startTransition] = useTransition();
  const [refreshError, setRefreshError] = useState(false);
  const [exportStates, setExportStates] = useState<Record<string, ExportState>>({
    md: "idle",
    pdf: "idle",
    csv: "idle",
  });

  function refreshRecommendation() {
    if (currentUserRole === "viewer") return;
    setRefreshError(false);

    startTransition(async () => {
      try {
        const response = await fetch(`${BACKEND}/api/v1/recommendations/refresh`, {
          method: "POST",
          cache: "no-store",
          credentials: "include",
        });

        if (!response.ok) throw new Error("Failed to refresh");
        const nextRecommendation = await response.json();
        setRecommendation(nextRecommendation);

        const reportsResponse = await fetch(`${BACKEND}/api/v1/reports`, { cache: "no-store", credentials: "include" });
        if (reportsResponse.ok) {
          const nextReports = (await reportsResponse.json()) as ReportHistoryItem[];
          setReports(nextReports);
        }
      } catch {
        setRefreshError(true);
      }
    });
  }

  function selectReport(reportId: number) {
    if (reportId === recommendation.id) return;

    setRefreshError(false);
    startTransition(async () => {
      try {
        const response = await fetch(`${BACKEND}/api/v1/reports/${reportId}`, { cache: "no-store", credentials: "include" });
        if (!response.ok) throw new Error("Failed to load report");
        const report = (await response.json()) as Recommendation;
        setRecommendation(report);
      } catch {
        setRefreshError(true);
      }
    });
  }

  async function handleExport(format: "md" | "pdf" | "csv") {
    setExportStates((state) => ({ ...state, [format]: "loading" }));

    try {
      const query =
        format === "csv"
          ? `${BACKEND}/api/v1/reports/export?format=${format}`
          : `${BACKEND}/api/v1/reports/export?format=${format}&report_id=${recommendation.id}`;
      const response = await fetch(query, { credentials: "include" });
      if (!response.ok) throw new Error("Failed to export report");

      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `cloudcost-report.${format}`;
      link.click();
      URL.revokeObjectURL(url);

      setExportStates((state) => ({ ...state, [format]: "done" }));
    } catch {
      setExportStates((state) => ({ ...state, [format]: "error" }));
    } finally {
      setTimeout(() => {
        setExportStates((state) => ({ ...state, [format]: "idle" }));
      }, 2200);
    }
  }

  const exportLabels: Record<"md" | "pdf" | "csv", Record<ExportState, string>> = {
    md: { idle: "Markdown", loading: "Preparing...", done: "Downloaded", error: "Try again" },
    pdf: { idle: "PDF", loading: "Preparing...", done: "Downloaded", error: "Try again" },
    csv: { idle: "CSV", loading: "Preparing...", done: "Downloaded", error: "Try again" },
  };

  const generatedAt = formatDateLabel(recommendation.generated_at);

  return (
    <div className="ai-panel">
      <div className="ai-head">
        <div>
          <p className="ai-kicker">AI Advisor</p>
          <h3>Recommendation Summary</h3>
          <p className="ai-meta">Updated {generatedAt}</p>
        </div>

        <button type="button" className="refresh-btn" onClick={refreshRecommendation} disabled={isPending || currentUserRole === "viewer"}>
          <RefreshIcon spinning={isPending} />
          <span>{currentUserRole === "viewer" ? "Reviewer access needed" : isPending ? "Refreshing..." : "Refresh Insight"}</span>
        </button>
      </div>

      {refreshError ? (
        <div className="ai-error-banner" role="alert">
          The recommendation service could not be refreshed. Showing the latest successful summary.
        </div>
      ) : null}

      <div className={`ai-body${isPending ? " ai-body-loading" : ""}`}>
        <p className="ai-summary">{recommendation.ai_summary}</p>

        {recommendation.top_opportunity ? (
          <div className="ai-opportunity">
            <span className="ai-opportunity-badge">Top opportunity</span>
            <p>{recommendation.top_opportunity}</p>
          </div>
        ) : null}

        <div className="ai-stats">
          <div className="ai-stat">
            <span className="ai-stat-label">Open findings</span>
            <strong>{findingsCount}</strong>
          </div>
          <div className="ai-stat">
            <span className="ai-stat-label">Report exports</span>
            <strong>3</strong>
          </div>
        </div>
      </div>

      <div className="report-preview-card">
        <div className="report-preview-head">
          <span className="ai-exports-label">Report preview</span>
          <Link href={`/reports/${recommendation.id}`} className="report-preview-link">
            Open full report
          </Link>
        </div>

        <div className="report-preview-body">
          <MarkdownContent content={recommendation.markdown_body} compact />
        </div>
      </div>

      <div className="ai-exports">
        <span className="ai-exports-label">Download report</span>

        <div className="export-buttons">
          {(["md", "pdf", "csv"] as const).map((format) => (
            <button
              key={format}
              type="button"
              className={`export-btn export-${exportStates[format]}`}
              onClick={() => handleExport(format)}
              disabled={exportStates[format] === "loading"}
            >
              <DownloadIcon />
              <span>{exportLabels[format][exportStates[format]]}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="report-history">
        <div className="report-history-head">
          <span className="ai-exports-label">Report history</span>
          <strong>{reports.length} saved</strong>
        </div>

        <div className="report-history-list">
          {reports.map((report) => (
            <button
              type="button"
              key={report.id}
              className={`report-history-item${report.id === recommendation.id ? " active" : ""}`}
              onClick={() => selectReport(report.id)}
              disabled={isPending}
            >
              <div>
                <strong>{report.top_opportunity}</strong>
                <span>{formatDateLabel(report.generated_at)}</span>
              </div>
              <p>{report.ai_summary}</p>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
