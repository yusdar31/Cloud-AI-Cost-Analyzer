export type Overview = {
  summary_date: string;
  total_cost: number;
  forecast_cost: number;
  estimated_savings: number;
  delta_percent: number;
};

export type BreakdownItem = {
  service_name: string;
  amount: number;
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
};

export type TrendPoint = {
  label: string;
  total_cost: number;
  estimated_savings: number;
};

export type Recommendation = {
  generated_at: string;
  ai_summary: string;
  markdown_body: string;
  top_opportunity: string;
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
  const [overview, breakdown, findings, trends, recommendation] = await Promise.all([
    fetchJson<Overview>("/overview"),
    fetchJson<BreakdownItem[]>("/breakdown"),
    fetchJson<Finding[]>("/findings"),
    fetchJson<TrendPoint[]>("/trends?window=30d"),
    fetchJson<Recommendation>("/recommendations/latest"),
  ]);

  return { overview, breakdown, findings, trends, recommendation };
}
