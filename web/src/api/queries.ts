// One hook per API answer. The live connection (live/LiveProvider.tsx) refreshes them by their keys.

import { keepPreviousData, QueryClient, useQuery } from "@tanstack/react-query";
import { ApiError, getJson } from "./client";
import type {
  AlertFilters,
  AlertPage,
  DayInsights,
  Evaluation,
  Health,
  InsightDays,
  Leader,
  LookupHit,
  MeaningMap,
  MeaningRoute,
  PipelineStats,
  Repo,
  SearchResults,
  Status,
  TimelinePoint,
  Top,
  WindowSeries,
} from "./types";

/** Worth asking again: the API or MongoDB is down. A 404 or a 422 stays what it is. */
export function isOutage(error: unknown): boolean {
  return !(error instanceof ApiError) || error.status === 0 || error.status >= 500;
}

export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 10_000,
        retry: (failures, error) => isOutage(error) && failures < 1,
        // During an outage, keep trying, so the page recovers by itself.
        refetchInterval: (query) => (query.state.error && isOutage(query.state.error) ? 5_000 : false),
      },
    },
  });
}

export const keys = {
  status: ["status"] as const,
  top: ["top"] as const,
  windows: ["windows"] as const,
  alerts: ["alerts"] as const,
  alertList: (filters: AlertFilters, limit: number) => ["alerts", filters, limit] as const,
  repos: ["repo"] as const,
  repo: (repo: string) => ["repo", repo] as const,
};

export const useStatus = () =>
  useQuery({ queryKey: keys.status, queryFn: ({ signal }) => getJson<Status>("/status", {}, signal) });

export const useTop = () =>
  useQuery({ queryKey: keys.top, queryFn: ({ signal }) => getJson<Top>("/top", {}, signal) });

export const useWindows = () =>
  useQuery({ queryKey: keys.windows, queryFn: ({ signal }) => getJson<WindowSeries>("/windows", {}, signal) });

export const useAlerts = (filters: AlertFilters, limit: number) =>
  useQuery({
    queryKey: keys.alertList(filters, limit),
    queryFn: ({ signal }) => getJson<AlertPage>("/alerts", { ...filters, limit }, signal),
    placeholderData: keepPreviousData, // a filter change keeps the old rows until the new ones are here
  });

/** The path of owner/name, with both parts encoded. The same for the API and for the app's own pages. */
export const repoPath = (repo: string) => `/repos/${repo.split("/").map(encodeURIComponent).join("/")}`;

export const useRepo = (repo: string) =>
  useQuery({ queryKey: keys.repo(repo), queryFn: ({ signal }) => getJson<Repo>(repoPath(repo), {}, signal) });

export const useInsightDays = () =>
  useQuery({
    queryKey: ["insight-days"],
    queryFn: ({ signal }) => getJson<InsightDays>("/insights/days", {}, signal),
  });

export const useInsights = (day: string | undefined) =>
  useQuery({
    queryKey: ["insights", day],
    queryFn: ({ signal }) => getJson<DayInsights>("/insights", { day }, signal),
    placeholderData: keepPreviousData,
  });

export const useEvaluation = () =>
  useQuery({ queryKey: ["eval"], queryFn: ({ signal }) => getJson<Evaluation>("/eval", {}, signal) });

const A_MINUTE = 60_000; // a new repo can join the results, but not from one second to the next

export const useSearch = (query: string) =>
  useQuery({
    queryKey: ["search", query],
    queryFn: ({ signal }) => getJson<SearchResults>("/search", { q: query }, signal),
    enabled: query !== "",
    staleTime: A_MINUTE,
  });

export const useSimilar = (repo: string, searchable: boolean) =>
  useQuery({
    queryKey: ["similar", repo],
    queryFn: ({ signal }) => getJson<SearchResults>(`${repoPath(repo)}/similar`, {}, signal),
    enabled: searchable,
    staleTime: A_MINUTE,
  });

// ---- The Network page and the new views. Polled: they count whole collections, cached by the API for a few
// seconds, so a few pages open at once cost MongoDB one scan.

export const usePipeline = () =>
  useQuery({
    queryKey: ["pipeline"],
    queryFn: ({ signal }) => getJson<PipelineStats>("/pipeline", {}, signal),
    refetchInterval: 4_000,
  });

export const useTimeline = () =>
  useQuery({
    queryKey: [...keys.windows, "timeline"],
    queryFn: ({ signal }) => getJson<{ items: TimelinePoint[] }>("/timeline", {}, signal),
  });

export const useLeaderboard = (limit = 25) =>
  useQuery({
    queryKey: [...keys.windows, "leaderboard", limit],
    queryFn: ({ signal }) => getJson<{ items: Leader[] }>("/leaderboard", { limit }, signal),
  });

export const useLookup = (text: string) =>
  useQuery({
    queryKey: ["lookup", text],
    queryFn: ({ signal }) => getJson<{ items: LookupHit[] }>("/lookup", { q: text }, signal),
    enabled: text.trim().length >= 2,
    placeholderData: keepPreviousData,
    staleTime: 30_000,
  });

export const useMeaningMap = () =>
  useQuery({
    queryKey: ["meaning-map"],
    queryFn: ({ signal }) => getJson<MeaningMap>("/meaning-map", {}, signal),
    staleTime: 60_000,
    refetchInterval: 120_000,
  });

export const useMeaningRoute = (query: string) =>
  useQuery({
    queryKey: ["meaning-route", query],
    queryFn: ({ signal }) => getJson<MeaningRoute>("/meaning-map/route", { q: query }, signal),
    enabled: query !== "",
    staleTime: A_MINUTE,
  });

export const useHealth = () =>
  useQuery({
    queryKey: ["health"],
    queryFn: ({ signal }) => getJson<Health>("/health", {}, signal),
    refetchInterval: 10_000,
    retry: false,
  });
