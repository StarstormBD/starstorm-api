import { expect, it } from "vitest";
import type { EvalRun } from "../api/types";
import { memoryTicks, seriesOf, STRUCTURES } from "./structures";

const run = (params: Record<string, number>, error: number, extraMetrics = {}): EvalRun => ({
  _id: JSON.stringify(params),
  params,
  error,
  extraMetrics,
  dataset: "2025-03-12",
});

it("judges runs against the team's targets", () => {
  const meets = (name: keyof typeof STRUCTURES, ...args: [number, object?]) =>
    STRUCTURES[name].target?.meets(run({}, ...args));
  expect(meets("hll", 0.0116, { p95: 0.0289 })).toBe(true);
  expect(meets("hll", 0.0116, { p95: 0.05 })).toBe(false);
  expect(meets("cms_top10", 8.9)).toBe(false);
  expect(meets("bloom", 0.00996)).toBe(true);
  expect(meets("lsh", 0.639)).toBe(false);
});

it("draws LSH's two corpus sizes as two lines, and everything else as one", () => {
  const lsh = [20000, 100000, 20000].map((n, index) => run({ n, bands: 16 + index, bitsPerBand: 8 }, 0.6));
  expect(seriesOf("lsh", lsh).map((series) => [series.name, series.runs.length])).toEqual([
    ["20,000 repositories", 2],
    ["100,000 repositories", 1],
  ]);
  expect(seriesOf("bloom", [run({ n: 50000, fpp: 0.01 }, 0.01)])).toHaveLength(1);
});

it("puts round sizes on the memory axis", () => {
  expect(memoryTicks(300, 900_000)).toEqual([1024, 10240, 102400]);
  expect(memoryTicks(60 * 1024 ** 2, 350 * 1024 ** 2).length).toBeGreaterThanOrEqual(2);
});
