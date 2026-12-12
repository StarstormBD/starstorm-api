import { expect, it } from "vitest";
import { formatTime } from "./format";
import { hourTicks, lastDay, withGaps, withQuietWindows } from "./series";

it("breaks the line where windows are missing", () => {
  const at = (time: string) => ({ windowStart: `2025-03-12T${time}:00Z`, distinctUsersApprox: 5 });
  const points = withGaps([at("10:00"), at("10:05"), at("11:00")]);
  expect(points.map((point) => point.distinctUsersApprox)).toEqual([5, 5, undefined, 5]);
});

it("leaves out windows from before the last 24 hours", () => {
  const starts = ["2025-03-12T23:40:00Z", "2026-12-11T10:00:00Z", "2026-12-11T10:05:00Z", "2026-12-12T10:00:00Z"];
  const kept = lastDay(starts.map((windowStart) => ({ windowStart })));
  expect(kept.map((window) => window.windowStart)).toEqual(starts.slice(2));
  expect(lastDay([])).toEqual([]);
});

it("puts the ticks of a day on whole hours", () => {
  const at = (time: string) => Date.parse(`2025-03-12T${time}:00Z`);
  expect(hourTicks(at("00:00"), at("23:40")).map(formatTime)).toEqual(["00:00", "04:00", "08:00", "12:00", "16:00", "20:00"]);
  expect(hourTicks(at("10:05"), at("10:20")).map(formatTime)).toEqual(["10:05", "10:20"]);
});

it("fills a repo's quiet windows with zero, over the whole day", () => {
  const history = [
    { windowStart: "2025-03-12T00:10:00Z", stars: 4, forks: 1, attention: 6 },
    { windowStart: "2025-03-12T00:20:00Z", stars: 2, forks: 0, attention: 2 },
  ];
  const attention = (latest?: string) => withQuietWindows(history, latest).map((point) => point.attention);
  expect(attention()).toEqual([0, 0, 6, 0, 2]);
  expect(attention("2025-03-12T00:30:00Z")).toEqual([0, 0, 6, 0, 2, 0, 0]);
  expect(attention("2026-12-12T10:00:00Z")).toHaveLength(288); // not the 21 months in between
  expect(withQuietWindows([], "2025-03-12T00:30:00Z")).toEqual([]);
});
