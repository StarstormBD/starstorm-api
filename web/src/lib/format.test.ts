import { expect, it } from "vitest";
import { formatDate, formatDecimal, formatDuration, formatTime } from "./format";

it("shows times in UTC, whatever the reader's time zone", () => {
  expect(formatTime("2025-03-12T00:05:00Z")).toBe("00:05");
  expect(formatTime("2025-03-12T23:59:59Z")).toBe("23:59");
  expect(formatDate("2025-03-12T23:59:59Z")).toBe("12 Mar 2025");
});

it("shows durations in hours and minutes", () => {
  expect([5, 60, 405].map(formatDuration)).toEqual(["5 min", "1 h", "6 h 45 min"]);
});

it("keeps two digits of a small average", () => {
  expect([1.4496, 0.01736, 21.41].map(formatDecimal)).toEqual(["1.4", "0.017", "21"]);
});
