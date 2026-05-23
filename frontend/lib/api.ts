export type Overview = {
  summary_date: string;
  total_cost: number;
  forecast_cost: number;
  estimated_savings: number;
  delta_percent: number;
  budget_target: number;
  budget_variance: number;
  budget_variance_percent: number;
};

export type BreakdownItem = {
  service_name: string;
  amount: number;
};

export type FindingActivity = {
  id: number;
  event_type: string;
  message: string;
  created_at: string;
};

export type Finding = {
  id: number;
  service_name: string;
  resource_id: string;
  resource_name: string;
  resource_type: string;
  region: string;
  severity: "HIGH" | "MEDIUM" | "LOW";
  title: string;
  monthly_savings: number;
  description: string;
  recommendation: string;
  status: string;
  owner_name: string;
  review_notes: string;
  detected_at: string;
  metadata_json: Record<string, unknown>;
  activities: FindingActivity[];
};

export type PaginatedFindingsResponse = {
  items: Finding[];
  total: number;
  page: number;
  page_size: number;
  open_count: number;
  services: string[];
};

export type TrendPoint = {
  label: string;
  total_cost: number;
  estimated_savings: number;
};

export type Recommendation = {
  id: number;
  generated_at: string;
  ai_summary: string;
  markdown_body: string;
  top_opportunity: string;
};

export type ChatMessage = {
  role: "user" | "assistant" | "system";
  content: string;
};

export type ReportHistoryItem = {
  id: number;
  generated_at: string;
  top_opportunity: string;
  ai_summary: string;
};

export type SessionUser = {
  id: number;
  username: string;
  display_name: string;
  role: "admin" | "reviewer" | "viewer";
};

export type BudgetTarget = {
  budget_month: string;
  amount: number;
  updated_at: string;
  updated_by_name: string;
};

export type AuditEvent = {
  id: number;
  category: "findings" | "budget" | "reports" | "collector" | string;
  event_type: string;
  actor_name: string;
  actor_role: string;
  message: string;
  target_type: string;
  target_label: string;
  target_path: string;
  created_at: string;
};

const apiBaseUrl = process.env.API_BASE_URL ?? "http://backend:8000/api/v1";

async function fetchJson<T>(path: string): Promise<T> {
  const response = await fetch(`${apiBaseUrl}${path}`, { cache: "no-store" });
  if (!response.ok) {
    throw new Error(`Failed to fetch ${path}`);
  }
  return response.json() as Promise<T>;
}

export async function getDashboardData() {
  const [overview, breakdown, findings, trends, recommendation, reports] = await Promise.all([
    fetchJson<Overview>("/overview"),
    fetchJson<BreakdownItem[]>("/breakdown"),
    fetchJson<PaginatedFindingsResponse>("/findings?page=1&page_size=8"),
    fetchJson<TrendPoint[]>("/trends?window=30d"),
    fetchJson<Recommendation>("/recommendations/latest"),
    fetchJson<ReportHistoryItem[]>("/reports"),
  ]);

  return { overview, breakdown, findings, trends, recommendation, reports };
}

export async function getReportById(reportId: number) {
  return fetchJson<Recommendation>(`/reports/${reportId}`);
}
