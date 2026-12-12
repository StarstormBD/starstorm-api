// How every chart's axes look. Recharts writes these colours into the elements themselves, so they can't
// come from the stylesheet, but they can use its variables.

const tick = { fill: "var(--ink-2)", fontSize: 12 };

/** The axis the marks stand on. */
export const baseAxis = { tick, tickLine: false, axisLine: { stroke: "var(--axis)" } };
/** The axis across it: only its numbers, next to the grid lines. */
export const valueAxis = { tick, tickLine: false, axisLine: false };

export const grid = { stroke: "var(--line)" };
export const cursorLine = { stroke: "var(--axis)" };
