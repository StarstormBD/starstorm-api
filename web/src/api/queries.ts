// One hook per API answer. The live connection (live/LiveProvider.tsx) refreshes them by their keys.

import { keepPreviousData, QueryClient, useQuery } from "@tanstack/react-query";
import { ApiError, getJson } from "./client";
import type { AlertFilters, AlertPage, Status, Top, WindowSeries } from "./types";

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
