import type { WindowPoint } from "../api/types";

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
