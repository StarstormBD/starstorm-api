import type { Alert, AlertFilters, AlertPage } from "../api/types";

export function matches(alert: Alert, filters: AlertFilters): boolean {
  if (filters.status && alert.status !== filters.status) return false;
  if (filters.suspicious && !alert.suspicious) return false;
  if (filters.category && (alert.category ?? "unexplained") !== filters.category) return false;
  return true;
}

/** The API's order: active first, then by start, newest first, ties by `_id`. */
export function inFeedOrder(a: Alert, b: Alert): number {
  const active = Number(b.status === "active") - Number(a.status === "active");
  return active || Date.parse(b.start) - Date.parse(a.start) || (a._id < b._id ? -1 : 1);
}

/** The list after one live alert: its row replaced by `_id`, added, moved or removed, as the filters say. */
export function applyAlert(page: AlertPage, alert: Alert, filters: AlertFilters, limit: number): AlertPage {
  const others = page.items.filter((item) => item._id !== alert._id);
  const wasListed = others.length < page.items.length;
  const listed = matches(alert, filters);
  return {
    items: (listed ? [...others, alert] : others).sort(inFeedOrder).slice(0, limit),
    total: page.total + Number(listed) - Number(wasListed),
  };
}
