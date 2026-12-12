// The API's answers, as documented at http://localhost:8000/docs. A field marked ? is left out when it has
// no value. Times are ISO-8601 in UTC.

export interface Status {
  available: boolean;
  label?: string;
  source?: "replay" | "live";
  speed?: number;
  githubTime?: string;
  lastFile?: string;
  nextFileExpectedAt?: string;
  delayed?: boolean;
  updatedAt?: string;
}

export interface RepoScore {
  repo: string;
  attention: number;
}

export interface TopWindow {
  windowStart: string;
  windowEnd?: string;
  top10Approx?: RepoScore[];
  top10Exact?: RepoScore[];
  distinctUsersApprox?: number;
  distinctUsersExact?: number;
  totalEvents?: number;
  noActivity: boolean;
}

export interface Top {
  window: TopWindow | null;
}

export interface WindowPoint {
  windowStart: string;
  distinctUsersApprox?: number;
  distinctUsersExact?: number;
  totalEvents?: number;
}

export interface WindowSeries {
  items: WindowPoint[];
}

export const CATEGORIES = [
  "ai_agent",
  "mcp_server_or_claude_skill",
  "dev_tool",
  "security",
  "learning_resource",
  "other",
] as const;

export type Category = (typeof CATEGORIES)[number];

export interface Alert {
  _id: string;
  repo: string;
  status?: "active" | "closed";
  start: string;
  end?: string;
  durationMinutes?: number;
  latestScore?: number;
  peakScore?: number;
  baseline?: number;
  rule?: "baseline" | "fixed";
  suspicious?: boolean;
  starFarmShare?: number;
  updatedAt?: string;
  category?: Category;
  reason?: string;
  explainedAt?: string;
}

export interface AlertPage {
  items: Alert[];
  total: number;
}

export interface AlertFilters {
  status?: "active" | "closed";
  suspicious?: true;
  category?: Category | "unexplained";
}
