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

export interface Baseline {
  meanAttention?: number;
  stddevAttention?: number;
  windows?: number;
  days?: string[];
}

export interface RepoWindow {
  windowStart: string;
  stars?: number;
  forks?: number;
  attention?: number;
}

export interface Repo {
  _id: string;
  firstSeen?: string;
  lastSeen?: string;
  totalStars?: number;
  totalForks?: number;
  peakAttention?: number;
  enrichStatus?: "pending" | "fetched" | "not_found";
  description?: string;
  topics?: string[];
  readme?: string;
  searchable: boolean;
  baseline: Baseline | null;
  history: RepoWindow[];
  alerts: Alert[];
}

export interface PeakHour {
  hour: number;
  eventType: string;
  events: number;
  windows: number;
}

export interface TrendDuration {
  repo: string;
  alertId: string;
  start: string;
  end: string;
  durationMinutes: number;
}

export interface CategoryCount {
  category: Category | "unexplained";
  alerts: number;
}

export interface TrendingLead {
  repo: string;
  firstTrendingAt: string;
  alreadyTrending: boolean;
  peakAttention: number;
  alertId?: string;
  alertStart?: string;
  hoursEarlier?: number;
}

export interface Insight<Row> {
  computedAt?: string;
  rows: Row[];
}

export interface DayInsights {
  day: string | null;
  peak_hours: Insight<PeakHour> | null;
  trend_duration: Insight<TrendDuration> | null;
  top_categories: Insight<CategoryCount> | null;
  trending_lead: Insight<TrendingLead> | null;
}

export interface InsightDays {
  items: string[];
}

export type StructureName = "hll" | "cms_top10" | "cms_star_farm" | "bloom" | "lsh";

export interface Cost {
  memoryBytes?: number;
  timeMs?: number;
}

export interface EvalRun {
  _id: string;
  params: Record<string, number>;
  metric?: string;
  error?: number;
  extraMetrics: Record<string, number>;
  approx?: Cost;
  exact?: Cost;
  dataset?: string;
  runAt?: string;
}

export interface Evaluation {
  items: { structure: StructureName; runs: EvalRun[] }[];
}

export interface SearchResult {
  repo: string;
  /** Cosine similarity: 1 is the same meaning. */
  score: number;
  label: "README" | "description only";
}

export interface SearchResults {
  results: SearchResult[];
  candidates: number;
}

// ---- The Network page, the leaderboard, the lookup and the map of meaning (read-only endpoints).

export interface PipelineStats {
  generatedAt: string;
  source?: "replay" | "live";
  speed?: number;
  githubTime?: string;
  lastFile?: string;
  windows: number;
  latestWindowStart?: string;
  latestWindowEnd?: string;
  events: number;
  eventsByType: Record<string, number>;
  latestEvents?: number;
  eventsPerSecond?: number;
  watermarkLagSeconds?: number;
  repoWindows: number;
  repos: { total: number; tracked: number; embedded: number; fetched: number; pending: number; notFound: number };
  alerts: { total: number; active: number; suspicious: number; explained: number };
  baselines: number;
  evalRuns: number;
  insights: number;
}

export interface TimelinePoint {
  windowStart: string;
  totalEvents?: number;
  eventsByType: Record<string, number>;
  distinctUsersApprox?: number;
  distinctUsersExact?: number;
  hllError?: number;
  top10Overlap?: number;
  topRepo?: string;
  topAttention?: number;
}

export interface Leader {
  repo: string;
  attention: number;
  totalStars: number;
  totalForks: number;
  peakAttention?: number;
  firstSeen?: string;
  lastSeen?: string;
  description?: string;
  alerts?: { count: number; active: boolean; suspicious: boolean; category?: Category };
  history: [string, number][];
}

export interface LookupHit {
  repo: string;
  peakAttention?: number;
  totalStars?: number;
  description?: string;
}

export interface MapPoint {
  repo: string;
  x: number;
  y: number;
  district: number;
  attention?: number;
  stars?: number;
  readme: boolean;
}

export interface MeaningMap {
  ready: boolean;
  embedded: number;
  points: MapPoint[];
  districts: { id: number; label: string; x: number; y: number; size: number }[];
}

export interface RoutedRepo {
  repo: string;
  x: number;
  y: number;
  score?: number;
  label?: string;
}

export interface MeaningRoute {
  x: number;
  y: number;
  bandKeys: string[];
  candidates: number;
  shown: RoutedRepo[];
  results: RoutedRepo[];
}

export interface Health {
  mongo: boolean;
  status: boolean;
  lshConfig: boolean;
  model: boolean;
  search: boolean;
}
