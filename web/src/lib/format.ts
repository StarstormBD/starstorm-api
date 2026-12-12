// Every time in StarStorm is GitHub's time, in UTC, so nothing here uses the reader's own time zone.

import type { Category } from "../api/types";

const utc = (options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", ...options });

const time = utc({ hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const date = utc({ day: "numeric", month: "short", year: "numeric" });
const shortDate = utc({ day: "numeric", month: "short" });

type Time = string | number;

/** 15:05 */
export const formatTime = (at: Time) => time.format(new Date(at));
/** 12 Mar 2025 */
export const formatDate = (at: Time) => date.format(new Date(at));
/** 12 Mar */
export const formatShortDate = (at: Time) => shortDate.format(new Date(at));

const whole = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });
/** 13,051 */
export const formatNumber = (value: number) => whole.format(value);

const decimal = new Intl.NumberFormat("en-US", { maximumSignificantDigits: 2 });
/** A small average, such as a baseline: 1.4, 0.017, 21 */
export const formatDecimal = (value: number) => (value >= 100 ? whole.format(value) : decimal.format(value));

/** 5 min, 1 h, 6 h 45 min */
export function formatDuration(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours === 0) return `${rest} min`;
  return rest === 0 ? `${hours} h` : `${hours} h ${rest} min`;
}

export const CATEGORY_NAMES: Record<Category | "unexplained", string> = {
  ai_agent: "AI agent",
  mcp_server_or_claude_skill: "MCP server or Claude skill",
  dev_tool: "Dev tool",
  security: "Security",
  learning_resource: "Learning resource",
  other: "Other",
  unexplained: "Not explained",
};
