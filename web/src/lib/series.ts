import type { RepoWindow, WindowPoint } from "../api/types";

const WINDOW_MS = 5 * 60_000;
const HOUR_MS = 60 * 60_000;

/** The windows of the 24 hours up to the newest one. The newest 288 windows can reach back much further:
 * after a switch from the replay to live mode, all the way to March 2025. */
export function lastDay(windows: WindowPoint[]): WindowPoint[] {
  const newest = windows.at(-1);
  if (!newest) return [];
  const from = Date.parse(newest.windowStart) - 24 * HOUR_MS;
  return windows.filter((window) => Date.parse(window.windowStart) > from);
}

export type TimedPoint = Partial<WindowPoint> & { time: number };

/** The windows with their time as a number, and an empty point wherever some are missing (e.g. an hour GH
 * Archive never published), so a line chart breaks there instead of drawing over the gap. */
export function withGaps(windows: WindowPoint[]): TimedPoint[] {
  const points: TimedPoint[] = [];
  for (const window of windows) {
    const time = Date.parse(window.windowStart);
    const previous = points.at(-1);
    if (previous && time - previous.time > WINDOW_MS) points.push({ time: previous.time + WINDOW_MS });
    points.push({ ...window, time });
  }
  return points;
}

/** Whole hours across a time range, at most about six of them, for a chart's time axis. */
export function hourTicks(first: number, last: number): number[] {
  const hours = [1, 2, 3, 4, 6, 12, 24].find((step) => (last - first) / (step * HOUR_MS) <= 6) ?? 24;
  const step = hours * HOUR_MS;
  const ticks = [];
  for (let at = Math.ceil(first / step) * step; at <= last; at += step) ticks.push(at);
  return ticks.length >= 2 ? ticks : [first, last];
}

export interface HistoryPoint {
  time: number;
  stars: number;
  forks: number;
  attention: number;
}

const DAY_MS = 24 * HOUR_MS;

/** A repo's attention in every window, zero in the quiet ones, which have no row: from the start of the day
 * it was first seen to the latest window (or the end of the day it was last seen, if that was earlier). */
export function withQuietWindows(history: RepoWindow[], latestWindow?: string): HistoryPoint[] {
  const first = history[0];
  const last = history.at(-1);
  if (!first || !last) return [];
  const rows = new Map(history.map((row) => [Date.parse(row.windowStart), row]));

  const start = Math.floor(Date.parse(first.windowStart) / DAY_MS) * DAY_MS;
  const lastSeen = Date.parse(last.windowStart);
  const endOfDay = (Math.floor(lastSeen / DAY_MS) + 1) * DAY_MS - WINDOW_MS;
  const latest = latestWindow === undefined ? lastSeen : Date.parse(latestWindow);
  const end = Math.max(lastSeen, Math.min(latest, endOfDay));

  const points: HistoryPoint[] = [];
  for (let time = start; time <= end; time += WINDOW_MS) {
    const { stars = 0, forks = 0, attention = 0 } = rows.get(time) ?? {};
    points.push({ time, stars, forks, attention });
  }
  return points;
}
