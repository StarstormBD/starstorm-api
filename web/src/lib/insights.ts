// What the Insights page works out from the batch job's rows.

import type { PeakHour, TrendDuration } from "../api/types";

export const EVENT_NAMES: Record<string, string> = {
  PushEvent: "Pushes",
  CreateEvent: "New repos and branches",
  PullRequestEvent: "Pull requests",
  WatchEvent: "Stars",
  ForkEvent: "Forks",
  IssuesEvent: "Issues",
  IssueCommentEvent: "Issue comments",
  PullRequestReviewEvent: "Reviews",
  PullRequestReviewCommentEvent: "Review comments",
  DeleteEvent: "Deleted branches",
  ReleaseEvent: "Releases",
  PublicEvent: "Repos made public",
  MemberEvent: "New collaborators",
  GollumEvent: "Wiki edits",
  CommitCommentEvent: "Commit comments",
};

export interface EventHours {
  eventType: string;
  name: string;
  /** Events per 5-minute window, by hour. Undefined for an hour without windows. */
  perWindow: (number | undefined)[];
  peakHour: number;
  peak: number;
}

/** Each event type's day, the busiest type first. Hours are compared by events per window, because the last
 * hour of a replay has only 9 windows. */
export function eventHours(rows: PeakHour[]): EventHours[] {
  const types = new Map<string, { total: number; perWindow: (number | undefined)[] }>();
  for (const { hour, eventType, events, windows } of rows) {
    const type = types.get(eventType) ?? { total: 0, perWindow: Array<number | undefined>(24).fill(undefined) };
    type.total += events;
    if (windows > 0) type.perWindow[hour] = events / windows;
    types.set(eventType, type);
  }
  return [...types]
    .sort(([, a], [, b]) => b.total - a.total)
    .map(([eventType, { perWindow }]) => {
      const peak = Math.max(...perWindow.map((value) => value ?? 0));
      return {
        eventType,
        name: EVENT_NAMES[eventType] ?? eventType,
        perWindow,
        peak,
        peakHour: perWindow.indexOf(peak),
      };
    });
}

// Alerts last a whole number of 5-minute windows, and most of them only one or two.
const DURATIONS: [label: string, from: number, to: number][] = [
  ["5", 0, 5],
  ["10", 6, 10],
  ["15", 11, 15],
  ["20", 16, 20],
  ["25–30", 21, 30],
  ["35–60", 31, 60],
  [">60", 61, Number.POSITIVE_INFINITY],
];

export function durationGroups(rows: TrendDuration[]): { label: string; trends: number }[] {
  return DURATIONS.map(([label, from, to]) => ({
    label,
    trends: rows.filter((row) => row.durationMinutes >= from && row.durationMinutes <= to).length,
  }));
}

export function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[middle]! : (sorted[middle - 1]! + sorted[middle]!) / 2;
}
