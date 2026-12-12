// What the Accuracy page says about each probabilistic structure. The numbers come from `eval_runs`; the
// targets are the ones the team set (spec SC-002 and SC-003, and the HyperLogLog decision of 1 December).

import type { EvalRun, StructureName } from "../api/types";
import { formatDecimal, formatNumber, formatPercent } from "./format";

export interface Structure {
  name: string;
  /** Where StarStorm uses it, and why it can't just count. */
  job: string;
  /** What `error` measures. */
  measure: string;
  format: (value: number) => string;
  better: "low" | "high";
  target?: { text: string; error: number; meets: (run: EvalRun) => boolean };
  setting: (params: Record<string, number>) => string;
  /** The part of the setting that varies, short enough for a label in the chart. */
  label: (params: Record<string, number>) => string;
  /** The other measures worth a column, by their name in `extraMetrics`. */
  extras: { key: string; name: string; format: (value: number) => string }[];
}

const stars = (value: number) => `${formatDecimal(value)} stars`;
const ofTen = (value: number) => `${Number(value.toFixed(2))} of 10`;
const sketchWidth = ({ width = 0 }: Record<string, number>) => `width ${formatNumber(width)}`;
const sketch = ({ width = 0, depth = 0 }: Record<string, number>) => `width ${formatNumber(width)} × depth ${depth}`;

export const STRUCTURES: Record<StructureName, Structure> = {
  hll: {
    name: "HyperLogLog++: people active",
    job: "Estimates how many different people are active in each 5-minute window, without keeping their names.",
    measure: "Mean error against the exact count",
    format: formatPercent,
    better: "low",
    target: {
      text: "mean error at most 2%, and 95% of windows within 4%",
      error: 0.02,
      meets: (run) => (run.error ?? 1) <= 0.02 && (run.extraMetrics.p95 ?? 1) <= 0.04,
    },
    setting: ({ rsd = 0 }) => `rsd ${rsd}`,
    label: ({ rsd = 0 }) => `rsd ${rsd}`,
    extras: [
      { key: "p95", name: "95% of windows within", format: formatPercent },
      { key: "max", name: "Worst window", format: formatPercent },
    ],
  },
  cms_top10: {
    name: "Count-Min Sketch: the top 10",
    job: "Adds up each repository's attention in a table of fixed size, and keeps the 10 highest for Rising now.",
    measure: "Repositories of the exact top 10 it also finds, on average",
    format: ofTen,
    better: "high",
    target: { text: "at least 9 of 10", error: 9, meets: (run) => (run.error ?? 0) >= 9 },
    setting: sketch,
    label: sketchWidth,
    extras: [
      { key: "min", name: "Worst window", format: ofTen },
      { key: "atLeast9", name: "Windows with 9 or 10", format: formatPercent },
    ],
  },
  cms_star_farm: {
    name: "Count-Min Sketch: star farms",
    job: "Counts each account's stars in the last hour, to find the accounts behind suspicious alerts.",
    measure: "Mean error of an account's star count",
    format: stars,
    better: "low",
    setting: sketch,
    label: sketchWidth,
    extras: [
      { key: "max", name: "Worst account", format: stars },
      { key: "misclassified", name: "Accounts wrongly judged", format: formatNumber },
    ],
  },
  bloom: {
    name: "Bloom filter: already fetched?",
    job: "Remembers which repositories were already read from GitHub, so the enricher doesn't fetch one twice.",
    measure: "New repositories it wrongly takes for known",
    format: formatPercent,
    better: "low",
    target: { text: "at most 1%", error: 0.01, meets: (run) => (run.error ?? 1) <= 0.01 },
    setting: ({ fpp = 0, n = 0 }) => `${formatPercent(fpp)} for ${formatNumber(n)} repos`,
    label: ({ fpp = 0 }) => `set to ${formatPercent(fpp)}`,
    extras: [
      { key: "false_negatives", name: "Known ones missed", format: formatNumber },
      { key: "hashes", name: "Hash functions", format: formatNumber },
    ],
  },
  lsh: {
    name: "LSH: similar repositories",
    job: "Picks the repositories worth comparing with a search, so it doesn't have to compare all of them.",
    measure: "Share of the true 10 most similar it finds (recall@10)",
    format: formatPercent,
    better: "high",
    target: { text: "at least 80%", error: 0.8, meets: (run) => (run.error ?? 0) >= 0.8 },
    setting: ({ bands = 0, bitsPerBand = 0 }) => `${bands} bands × ${bitsPerBand} bits`,
    label: ({ bands = 0, bitsPerBand = 0 }) => `${bands} × ${bitsPerBand}`,
    extras: [
      { key: "candidate_share", name: "Repositories compared", format: formatPercent },
      { key: "recall_written", name: "Recall, written queries", format: formatPercent },
    ],
  },
};

export interface Series {
  name: string;
  runs: EvalRun[];
}

/** One line per dataset and, for LSH, per number of repositories: runs on different data don't compare.
 * Runs come smallest memory first. LSH's settings all take about the same, so they go by their bits. */
export function seriesOf(structure: StructureName, runs: EvalRun[]): Series[] {
  const datasets = new Set(runs.map((run) => run.dataset)).size;
  const bits = (run: EvalRun) => run.params.bitsPerBand ?? 0;
  const inOrder = structure === "lsh" ? [...runs].sort((a, b) => bits(a) - bits(b)) : runs;
  const groups = new Map<string, EvalRun[]>();
  for (const run of inOrder) {
    const parts = [];
    if (structure === "lsh" && run.params.n) parts.push(`${formatNumber(run.params.n)} repositories`);
    if (datasets > 1 && run.dataset) parts.push(run.dataset);
    const name = parts.join(", ");
    groups.set(name, [...(groups.get(name) ?? []), run]);
  }
  return [...groups].map(([name, group]) => ({ name, runs: group }));
}

/** Round sizes for a logarithmic memory axis: 1 KB, 10 KB, 100 KB, ... with steps between when few fit. */
export function memoryTicks(from: number, to: number): number[] {
  for (const steps of [[1], [1, 3], [1, 2, 5]]) {
    const ticks = [];
    for (let unit = 0; unit < 3; unit++) {
      for (const power of [1, 10, 100]) {
        for (const step of steps) {
          const bytes = step * power * 1024 ** unit;
          if (bytes >= from && bytes <= to) ticks.push(bytes);
        }
      }
    }
    if (ticks.length >= 3) return ticks.sort((a, b) => a - b);
  }
  return [from, to];
}

