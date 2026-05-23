import { cookies } from "next/headers";
import type { AuditEvent, BudgetTarget, BreakdownItem, Overview, PaginatedFindingsResponse, Recommendation, ReportHistoryItem, SessionUser, TrendPoint } from "./api";

const apiBaseUrl = process.env.API_BASE_URL ?? "http://backend:8000/api/v1";

async function fetchServerJson<T>(path: string): Promise<T> {
  const cookieStore = await cookies();
  const cookieHeader = cookieStore.toString();
  const response = await fetch(`${apiBaseUrl}${path}`, {
    cache: "no-store",
    headers: cookieHeader ? { cookie: cookieHeader } : undefined,
  });

  if (!response.ok) {
    throw new Error(`Failed to fetch ${path}`);
  }

  return response.json() as Promise<T>;
}

export async function getServerSessionUser(): Promise<SessionUser | null> {
  try {
    return await fetchServerJson<SessionUser>("/auth/me");
  } catch {
    return null;
  }
}

export async function getDashboardData() {
  const [overview, breakdown, findings, trends, recommendation, reports, budget, users] = await Promise.all([
    fetchServerJson<Overview>("/overview"),
    fetchServerJson<BreakdownItem[]>("/breakdown"),
    fetchServerJson<PaginatedFindingsResponse>("/findings?page=1&page_size=8"),
    fetchServerJson<TrendPoint[]>("/trends?window=30d"),
    fetchServerJson<Recommendation>("/recommendations/latest"),
    fetchServerJson<ReportHistoryItem[]>("/reports"),
    fetchServerJson<BudgetTarget>("/budget/current"),
    fetchServerJson<SessionUser[]>("/users"),
  ]);

  return { overview, breakdown, findings, trends, recommendation, reports, budget, users };
}

export async function getReportById(reportId: number) {
  return fetchServerJson<Recommendation>(`/reports/${reportId}`);
}

export async function getAuditActivities(category?: string) {
  const search = category ? `?category=${encodeURIComponent(category)}` : "";
  return fetchServerJson<AuditEvent[]>(`/activities${search}`);
}

export async function getFindingById(findingId: number) {
  return fetchServerJson<PaginatedFindingsResponse["items"][number]>(`/findings/${findingId}`);
}
