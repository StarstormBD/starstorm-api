// The network's lines. Each colour means the same thing on every page.

export type LineId = "trunk" | "cobalt" | "scarlet" | "green" | "amber" | "batch";

export interface Line {
  id: LineId;
  name: string;
  /** What runs on it, in the pipeline's own words. */
  carries: string;
  color: string;
}

export const LINES: Record<LineId, Line> = {
  trunk: { id: "trunk", name: "Event line", carries: "github-events: every public GitHub event", color: "var(--trunk)" },
  cobalt: { id: "cobalt", name: "Window line", carries: "repo-windows: attention per repo per 5 minutes", color: "var(--cobalt)" },
  scarlet: { id: "scarlet", name: "Alert line", carries: "trend-alerts: spikes opened, updated, closed", color: "var(--scarlet)" },
  green: { id: "green", name: "Enrich line", carries: "repos-to-enrich: READMEs, embeddings, LSH keys", color: "var(--green)" },
  amber: { id: "amber", name: "Sketches", carries: "HyperLogLog, Count-Min Sketch, Bloom filter, LSH", color: "var(--amber)" },
  batch: { id: "batch", name: "Batch line", carries: "Spark SQL: baselines, insights, accuracy runs", color: "var(--trunk)" },
};

/** The colours of the event mix. Stars and forks are what Q1 counts, so they ride the window line in its blue;
 * everything else is the trunk's white in steps. No other line's ink, so each ink keeps its one meaning. */
export const EVENT_COLORS: Record<string, string> = {
  WatchEvent: "var(--cobalt)",
  ForkEvent: "var(--cobalt-ink)",
  CreateEvent: "color-mix(in srgb, var(--trunk) 85%, var(--ground))",
  PushEvent: "color-mix(in srgb, var(--trunk) 60%, var(--ground))",
  PullRequestEvent: "color-mix(in srgb, var(--trunk) 40%, var(--ground))",
};
export const OTHER_EVENTS = "color-mix(in srgb, var(--trunk) 22%, var(--ground))";
