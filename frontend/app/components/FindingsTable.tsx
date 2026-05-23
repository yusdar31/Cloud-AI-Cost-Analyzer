"use client";

import Link from "next/link";
import { MarkdownContent } from "./MarkdownContent";
import { useDeferredValue, useEffect, useMemo, useState, useTransition } from "react";
import type { Finding, PaginatedFindingsResponse, SessionUser } from "../../lib/api";

type FindingsTableProps = {
  initialData: PaginatedFindingsResponse;
  currentUserRole?: "admin" | "reviewer" | "viewer";
  users: SessionUser[];
};

type SeverityFilter = "ALL" | Finding["severity"];
type StatusFilter = "ALL" | "open" | "acknowledged" | "in_progress" | "resolved";
type SortBy = "savings" | "detected_at" | "severity" | "title";
type SortOrder = "asc" | "desc";
type AlertFilterDetail = {
  q?: string;
  severity?: SeverityFilter;
  status?: StatusFilter;
  service?: string;
  sortBy?: SortBy;
  sortOrder?: SortOrder;
};

const BACKEND = process.env.NEXT_PUBLIC_BACKEND_ORIGIN ?? "http://localhost:8000";
const PAGE_SIZE = 8;

const SEVERITY_LABELS: Record<Finding["severity"], string> = {
  HIGH: "High",
  MEDIUM: "Medium",
  LOW: "Low",
};

const STATUS_LABELS: Record<string, string> = {
  open: "Open",
  acknowledged: "Acknowledged",
  in_progress: "In Progress",
  resolved: "Resolved",
};

const SORT_BY_LABELS: Record<SortBy, string> = {
  savings: "Highest savings",
  detected_at: "Newest finding",
  severity: "Severity",
  title: "Title",
};

const SORT_ORDER_LABELS: Record<SortOrder, string> = {
  desc: "Descending",
  asc: "Ascending",
};

function currency(value: number) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}

function EmptyState({ title, description }: { title: string; description: string }) {
  return (
    <div className="findings-empty">
      <h4>{title}</h4>
      <p>{description}</p>
    </div>
  );
}

function formatMetadata(metadata: Record<string, unknown>) {
  return Object.entries(metadata).slice(0, 6);
}

function formatDateTime(value: string) {
  return new Date(value).toLocaleString("en-US", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function buildFindingsQuery(params: {
  q: string;
  severity: SeverityFilter;
  status: StatusFilter;
  service: string;
  sortBy: SortBy;
  sortOrder: SortOrder;
  page: number;
}) {
  const searchParams = new URLSearchParams({
    page: String(params.page),
    page_size: String(PAGE_SIZE),
    sort_by: params.sortBy,
    sort_order: params.sortOrder,
  });

  if (params.q.trim()) searchParams.set("q", params.q.trim());
  if (params.severity !== "ALL") searchParams.set("severity", params.severity);
  if (params.status !== "ALL") searchParams.set("status", params.status);
  if (params.service !== "ALL") searchParams.set("service", params.service);

  return searchParams.toString();
}

export function FindingsTable({ initialData, currentUserRole = "viewer", users }: FindingsTableProps) {
  const [data, setData] = useState(initialData);
  const [query, setQuery] = useState("");
  const [severity, setSeverity] = useState<SeverityFilter>("ALL");
  const [status, setStatus] = useState<StatusFilter>("ALL");
  const [service, setService] = useState("ALL");
  const [sortBy, setSortBy] = useState<SortBy>("savings");
  const [sortOrder, setSortOrder] = useState<SortOrder>("desc");
  const [page, setPage] = useState(1);
  const [selectedId, setSelectedId] = useState<number | null>(initialData.items[0]?.id ?? null);
  const [ownerDraft, setOwnerDraft] = useState(initialData.items[0]?.owner_name ?? "");
  const [notesDraft, setNotesDraft] = useState(initialData.items[0]?.review_notes ?? "");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [generatedScript, setGeneratedScript] = useState<{type: string, content: string} | null>(null);
  const [isGeneratingScript, setIsGeneratingScript] = useState(false);
  const [isPending, startTransition] = useTransition();
  const deferredQuery = useDeferredValue(query);

  const selectedFinding =
    data.items.find((item) => item.id === selectedId) ??
    data.items[0] ??
    null;

  const paginationLabel = useMemo(() => {
    if (!data.total) return "No findings";
    const start = (data.page - 1) * data.page_size + 1;
    const end = Math.min(start + data.page_size - 1, data.total);
    return `Showing ${start}-${end} of ${data.total}`;
  }, [data.page, data.page_size, data.total]);

  const ownerOptions = useMemo(() => {
    const baseOptions = users.map((user) => ({
      value: user.display_name,
      label: `${user.display_name} (${user.role})`,
    }));

    if (ownerDraft && !baseOptions.some((option) => option.value === ownerDraft)) {
      return [{ value: ownerDraft, label: `${ownerDraft} (legacy)` }, ...baseOptions];
    }

    return baseOptions;
  }, [ownerDraft, users]);

  useEffect(() => {
    setOwnerDraft(selectedFinding?.owner_name ?? "");
    setNotesDraft(selectedFinding?.review_notes ?? "");
    setSaveMessage(null);
    setGeneratedScript(null);
  }, [selectedFinding?.id, selectedFinding?.owner_name, selectedFinding?.review_notes]);

  useEffect(() => {
    const controller = new AbortController();
    setErrorMessage(null);

    startTransition(async () => {
      try {
        const queryString = buildFindingsQuery({
          q: deferredQuery,
          severity,
          status,
          service,
          sortBy,
          sortOrder,
          page,
        });
        const response = await fetch(`${BACKEND}/api/v1/findings?${queryString}`, {
          cache: "no-store",
          credentials: "include",
          signal: controller.signal,
        });
        if (!response.ok) throw new Error("Failed to load findings.");
        const nextData = (await response.json()) as PaginatedFindingsResponse;
        setData(nextData);
        setSelectedId((current) => {
          if (current && nextData.items.some((item) => item.id === current)) return current;
          return nextData.items[0]?.id ?? null;
        });
      } catch (error) {
        if (error instanceof Error && error.name === "AbortError") return;
        setErrorMessage("The findings list could not be refreshed. Please try again.");
      }
    });

    return () => controller.abort();
  }, [deferredQuery, severity, status, service, sortBy, sortOrder, page]);

  useEffect(() => {
    function applyAlertFilter(event: Event) {
      const customEvent = event as CustomEvent<AlertFilterDetail>;
      const detail = customEvent.detail ?? {};
      setQuery(detail.q ?? "");
      setSeverity(detail.severity ?? "ALL");
      setStatus(detail.status ?? "ALL");
      setService(detail.service ?? "ALL");
      setSortBy(detail.sortBy ?? "savings");
      setSortOrder(detail.sortOrder ?? "desc");
      setPage(1);
      setSaveMessage("Filters updated from alert center.");
      setErrorMessage(null);
      document.getElementById("findings")?.scrollIntoView({ behavior: "smooth", block: "start" });
    }

    window.addEventListener("apply-findings-filter", applyAlertFilter as EventListener);
    return () => window.removeEventListener("apply-findings-filter", applyAlertFilter as EventListener);
  }, []);

  function resetPageAndSet<T>(setter: (value: T) => void, value: T) {
    setter(value);
    setPage(1);
  }

  function applyUpdatedFinding(updatedFinding: Finding) {
    setData((current) => ({
      ...current,
      open_count:
        current.open_count +
        (updatedFinding.status === "open" ? 1 : 0) -
        (current.items.find((item) => item.id === updatedFinding.id)?.status === "open" ? 1 : 0),
      items: current.items.map((item) => (item.id === updatedFinding.id ? updatedFinding : item)),
    }));
  }

  function updateFindingStatus(findingId: number, nextStatus: string) {
    setErrorMessage(null);
    setSaveMessage(null);

    startTransition(async () => {
      try {
        const response = await fetch(`${BACKEND}/api/v1/findings/${findingId}`, {
          method: "PATCH",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status: nextStatus }),
        });

        if (!response.ok) throw new Error("Failed to update finding status.");
        const updatedFinding = (await response.json()) as Finding;
        applyUpdatedFinding(updatedFinding);
        setSaveMessage("Finding workflow status updated.");
      } catch {
        setErrorMessage("The finding status could not be updated. Please try again.");
      }
    });
  }

  // Added by Antigravity - Auto Remediation Feature
  function isAutoFixSupported(resourceType: string) {
    return true;
  }

  function autoRemediate(findingId: number) {
    if (!window.confirm("Are you sure you want to let the system automatically fix this in AWS? This action cannot be undone.")) return;
    
    setErrorMessage(null);
    setSaveMessage(null);

    startTransition(async () => {
      try {
        const response = await fetch(`${BACKEND}/api/v1/findings/${findingId}/remediate`, {
          method: "POST",
          credentials: "include",
        });

        if (!response.ok) {
          const errorData = await response.json();
          throw new Error(errorData.detail || "Failed to auto-remediate.");
        }
        const updatedFinding = (await response.json()) as Finding;
        applyUpdatedFinding(updatedFinding);
        setSaveMessage("Automated remediation successful!");
      } catch (err: any) {
        setErrorMessage(err.message || "Auto-remediation failed. Please try again.");
      }
    });
  }

  async function generateScript(type: "cli" | "terraform") {
    if (!selectedFinding) return;
    setErrorMessage(null);
    setSaveMessage(null);
    setIsGeneratingScript(true);
    setGeneratedScript(null);

    try {
      const response = await fetch(`${BACKEND}/api/v1/findings/${selectedFinding.id}/generate-script?type=${type}`, {
        method: "POST",
        credentials: "include",
      });

      if (!response.ok) {
        throw new Error("Failed to generate script.");
      }
      const data = await response.json();
      setGeneratedScript({ type: data.type, content: data.script });
    } catch (err: any) {
      setErrorMessage(err.message || "Failed to generate script.");
    } finally {
      setIsGeneratingScript(false);
    }
  }

  function saveFindingReview() {
    if (!selectedFinding) return;

    setErrorMessage(null);
    setSaveMessage(null);

    startTransition(async () => {
      try {
        const response = await fetch(`${BACKEND}/api/v1/findings/${selectedFinding.id}`, {
          method: "PATCH",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            owner_name: ownerDraft,
            review_notes: notesDraft,
          }),
        });

        if (!response.ok) throw new Error("Failed to save finding review.");
        const updatedFinding = (await response.json()) as Finding;
        applyUpdatedFinding(updatedFinding);
        setSaveMessage("Owner and review notes saved.");
      } catch {
        setErrorMessage("The owner or notes could not be saved. Please try again.");
      }
    });
  }

  if (!initialData.items.length) {
    return (
      <EmptyState
        title="No optimization findings"
        description="The analyzer did not detect active waste patterns for this account snapshot."
      />
    );
  }

  return (
    <div className="findings-workspace">
      <div className="findings-toolbar">
        <label className="findings-search">
          <span className="sr-only">Search findings</span>
          <input
            type="search"
            value={query}
            onChange={(event) => resetPageAndSet(setQuery, event.target.value)}
            placeholder="Search resource, issue, or region"
          />
        </label>

        <div className="findings-filters">
          <label className="findings-filter">
            <span className="sr-only">Filter by severity</span>
            <select value={severity} onChange={(event) => resetPageAndSet(setSeverity, event.target.value as SeverityFilter)}>
              <option value="ALL">All severity</option>
              <option value="HIGH">High</option>
              <option value="MEDIUM">Medium</option>
              <option value="LOW">Low</option>
            </select>
          </label>

          <label className="findings-filter">
            <span className="sr-only">Filter by status</span>
            <select value={status} onChange={(event) => resetPageAndSet(setStatus, event.target.value as StatusFilter)}>
              <option value="ALL">All status</option>
              <option value="open">Open</option>
              <option value="acknowledged">Acknowledged</option>
              <option value="in_progress">In Progress</option>
              <option value="resolved">Resolved</option>
            </select>
          </label>

          <label className="findings-filter">
            <span className="sr-only">Filter by service</span>
            <select value={service} onChange={(event) => resetPageAndSet(setService, event.target.value)}>
              <option value="ALL">All services</option>
              {data.services.map((serviceOption) => (
                <option key={serviceOption} value={serviceOption}>
                  {serviceOption}
                </option>
              ))}
            </select>
          </label>

          <label className="findings-filter">
            <span className="sr-only">Sort findings by</span>
            <select value={sortBy} onChange={(event) => resetPageAndSet(setSortBy, event.target.value as SortBy)}>
              {Object.entries(SORT_BY_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>

          <label className="findings-filter">
            <span className="sr-only">Sort order</span>
            <select value={sortOrder} onChange={(event) => resetPageAndSet(setSortOrder, event.target.value as SortOrder)}>
              {Object.entries(SORT_ORDER_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>

      <div className="findings-summary-row">
        <span>{paginationLabel}</span>
        <span>{data.open_count} open findings</span>
      </div>

      {errorMessage ? (
        <div className="findings-inline-error" role="alert">
          {errorMessage}
        </div>
      ) : null}

      {saveMessage ? <div className="findings-inline-success">{saveMessage}</div> : null}

      <div className="findings-split">
        <div className="findings-table-wrap">
          <div className="findings-table-head">
            <span>Resource ID</span>
            <span>Issue Type</span>
            <span>Severity</span>
            <span>Status</span>
            <span>Est. Savings</span>
          </div>

          <div className="findings-list">
            {data.items.length ? (
              data.items.map((finding) => (
                <button
                  type="button"
                  className={`finding-row finding-row-button${selectedFinding?.id === finding.id ? " active" : ""}`}
                  key={finding.id}
                  onClick={() => setSelectedId(finding.id)}
                >
                  <div className="finding-id">{finding.resource_id}</div>
                  <div className="finding-title">{finding.title}</div>
                  <div>
                    <span className={`severity-pill severity-${finding.severity.toLowerCase()}`}>
                      {SEVERITY_LABELS[finding.severity]}
                    </span>
                  </div>
                  <div className="finding-status">{STATUS_LABELS[finding.status] ?? finding.status}</div>
                  <div className="finding-savings">{currency(finding.monthly_savings)}/mo</div>
                </button>
              ))
            ) : (
              <EmptyState
                title="No findings match these filters"
                description="Try clearing one of the filters or broadening your search terms."
              />
            )}
          </div>

          <div className="findings-pagination">
            <button type="button" className="pagination-btn" onClick={() => setPage((current) => Math.max(1, current - 1))} disabled={page === 1 || isPending}>
              Previous
            </button>
            <span>
              Page {data.page} of {Math.max(1, Math.ceil(data.total / data.page_size))}
            </span>
            <button
              type="button"
              className="pagination-btn"
              onClick={() => setPage((current) => current + 1)}
              disabled={page >= Math.ceil(data.total / data.page_size) || isPending || data.total === 0}
            >
              Next
            </button>
          </div>
        </div>

        {selectedFinding ? (
          <aside className="finding-drawer">
            <div className="finding-drawer-head">
              <div>
                <p className="drawer-kicker">Finding detail</p>
                <h4>{selectedFinding.title}</h4>
              </div>

              <span className={`severity-pill severity-${selectedFinding.severity.toLowerCase()}`}>
                {SEVERITY_LABELS[selectedFinding.severity]}
              </span>
            </div>

            <div className="finding-drawer-grid">
              <div className="drawer-meta">
                <span>Resource</span>
                <strong>{selectedFinding.resource_name || selectedFinding.resource_id}</strong>
              </div>
              <div className="drawer-meta">
                <span>Service</span>
                <strong>{selectedFinding.service_name}</strong>
              </div>
              <div className="drawer-meta">
                <span>Region</span>
                <strong>{selectedFinding.region}</strong>
              </div>
              <div className="drawer-meta">
                <span>Monthly savings</span>
                <strong>{currency(selectedFinding.monthly_savings)}</strong>
              </div>
            </div>

            <div className="drawer-block">
              <span className="drawer-label">Description</span>
              <p>{selectedFinding.description}</p>
            </div>

            <div className="drawer-block">
              <span className="drawer-label">Recommended action</span>
              <p>{selectedFinding.recommendation}</p>
            </div>

            <div className="drawer-block">
              <span className="drawer-label">Workflow status</span>
              <label className="drawer-status-select">
                <span className="sr-only">Update finding status</span>
                <select
                  value={selectedFinding.status}
                  disabled={isPending || currentUserRole === "viewer"}
                  onChange={(event) => updateFindingStatus(selectedFinding.id, event.target.value)}
                >
                  <option value="open">Open</option>
                  <option value="acknowledged">Acknowledged</option>
                  <option value="in_progress">In Progress</option>
                  <option value="resolved">Resolved</option>
                </select>
              </label>
              {/* Added by Antigravity - Auto Remediation Feature */}
              {currentUserRole === "admin" && isAutoFixSupported(selectedFinding.resource_type) && (
                <button
                  type="button"
                  className="drawer-save-btn"
                  style={{ marginTop: "12px", background: "rgba(252, 165, 165, 0.15)", color: "#fca5a5", border: "1px solid rgba(252, 165, 165, 0.3)" }}
                  onClick={() => autoRemediate(selectedFinding.id)}
                  disabled={isPending || selectedFinding.status === "resolved"}
                >
                  {selectedFinding.status === "resolved" ? "Already Resolved" : "⚡ Auto-Fix in AWS"}
                </button>
              )}
            </div>

            <div className="drawer-block ai-autofix-block">
              <span className="drawer-label">✨ AI Auto-Fix Scripts</span>
              <p className="autofix-help">Generate remediation scripts using AI based on this finding's context.</p>
              <div className="autofix-buttons">
                <button
                  type="button"
                  className="drawer-save-btn autofix-btn"
                  onClick={() => generateScript("cli")}
                  disabled={isGeneratingScript || isPending || currentUserRole === "viewer"}
                >
                  Generate AWS CLI
                </button>
                <button
                  type="button"
                  className="drawer-save-btn autofix-btn autofix-btn-tf"
                  onClick={() => generateScript("terraform")}
                  disabled={isGeneratingScript || isPending || currentUserRole === "viewer"}
                >
                  Generate Terraform
                </button>
              </div>
              
              {isGeneratingScript && (
                <div className="autofix-loading">AI is analyzing context and writing script...</div>
              )}
              
              {generatedScript && (
                <div className="autofix-result">
                  <div className="autofix-result-head">
                    <span>Generated {generatedScript.type === "cli" ? "CLI Script" : "Terraform Code"}</span>
                    <button type="button" onClick={() => navigator.clipboard.writeText(generatedScript.content)}>Copy</button>
                  </div>
                  <MarkdownContent content={generatedScript.content} compact={true} />
                </div>
              )}
            </div>

            <div className="finding-drawer-grid">
              <label className="drawer-input">
                <span className="drawer-label">Owner</span>
                <select
                  className="drawer-owner-select"
                  value={ownerDraft}
                  onChange={(event) => setOwnerDraft(event.target.value)}
                  disabled={currentUserRole === "viewer"}
                >
                  <option value="">Unassigned</option>
                  {ownerOptions.map((owner) => (
                    <option key={owner.value} value={owner.value}>
                      {owner.label}
                    </option>
                  ))}
                </select>
              </label>

              <div className="drawer-block">
                <span className="drawer-label">Detected at</span>
                <p>{formatDateTime(selectedFinding.detected_at)}</p>
              </div>
            </div>

            <label className="drawer-textarea">
              <span className="drawer-label">Review notes</span>
              <textarea
                value={notesDraft}
                onChange={(event) => setNotesDraft(event.target.value)}
                rows={4}
                placeholder="Add reviewer notes, mitigation steps, or follow-up context"
                disabled={currentUserRole === "viewer"}
              />
            </label>

            <div className="drawer-actions">
              <button
                type="button"
                className="drawer-save-btn"
                onClick={saveFindingReview}
                disabled={isPending || currentUserRole === "viewer"}
              >
                {currentUserRole === "viewer" ? "Reviewer access needed" : "Save owner and notes"}
              </button>
              <Link href={`/findings/${selectedFinding.id}`} className="report-back-link">
                Open detail page
              </Link>
            </div>

            <div className="drawer-block">
              <span className="drawer-label">Activity log</span>
              <div className="drawer-activity-list">
                {selectedFinding.activities.length ? (
                  selectedFinding.activities.map((activity) => (
                    <div className="drawer-activity-item" key={activity.id}>
                      <p>{activity.message}</p>
                      <span>{formatDateTime(activity.created_at)}</span>
                    </div>
                  ))
                ) : (
                  <p>No review activity yet for this finding.</p>
                )}
              </div>
            </div>

            <div className="drawer-block">
              <span className="drawer-label">Resource metadata</span>
              <div className="drawer-metadata">
                {formatMetadata(selectedFinding.metadata_json).length ? (
                  formatMetadata(selectedFinding.metadata_json).map(([key, value]) => (
                    <div className="drawer-metadata-row" key={key}>
                      <span>{key}</span>
                      <strong>{String(value)}</strong>
                    </div>
                  ))
                ) : (
                  <p>No additional metadata captured for this finding.</p>
                )}
              </div>
            </div>
          </aside>
        ) : null}
      </div>
    </div>
  );
}
