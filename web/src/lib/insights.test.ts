import { expect, it } from "vitest";
import type { TrendDuration } from "../api/types";
import { durationGroups, eventHours, median } from "./insights";

it("compares hours by events per window, not by events", () => {
  const row = (hour: number, events: number, windows: number) => ({ hour, eventType: "WatchEvent", events, windows });
  const [stars] = eventHours([row(22, 120, 12), row(23, 108, 9)]);
  expect(stars).toMatchObject({ name: "Stars", peakHour: 23, peak: 12 });
  expect(stars?.perWindow[0]).toBeUndefined();
});

it("puts the busiest event type first and keeps an unknown one's own name", () => {
  const row = (eventType: string, events: number) => ({ hour: 0, eventType, events, windows: 12 });
  expect(eventHours([row("NewEvent", 1), row("PushEvent", 9)]).map((type) => type.name)).toEqual(["Pushes", "NewEvent"]);
});

it("puts every duration in one group", () => {
  const rows = [5, 5, 10, 25, 60, 65, 405].map((durationMinutes) => ({ durationMinutes }) as TrendDuration);
  expect(durationGroups(rows).map((group) => group.trends)).toEqual([2, 1, 0, 0, 1, 1, 2]);
});

it("takes the middle of the sorted values", () => {
  expect([median([30, 5, 10]), median([10, 5])]).toEqual([10, 7.5]);
});
