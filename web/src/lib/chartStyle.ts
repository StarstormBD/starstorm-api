// How every chart's axes look. Recharts writes these colours into the elements themselves, so they can't
// come from the stylesheet, but they can use its variables.

const tick = { fill: "var(--ink-2)", fontSize: 12 };

/** The axis the marks stand on. */
export const baseAxis = { tick, tickLine: false, axisLine: { stroke: "var(--axis)" } };
/** The axis across it: only its numbers, next to the grid lines. */
export const valueAxis = { tick, tickLine: false, axisLine: false };

export const grid = { stroke: "var(--line)" };
export const cursorLine = { stroke: "var(--axis)" };

/** A value axis from 0 in round steps (1, 2 or 5 times a power of ten), at most five of them, that reaches
 * `highest`. Recharts' own steps can be 45 or 0.95. */
export function fromZero(highest: number): { domain: [number, number]; ticks: number[] } {
  const rough = (highest || 1) / 5;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = power * ([1, 2, 5, 10].find((factor) => factor * power >= rough * 0.999) ?? 10);
  const steps = Math.ceil((highest || 1) / step - 0.001);
  const ticks = Array.from({ length: steps + 1 }, (_, index) => Number((index * step).toPrecision(12)));
  return { domain: [0, ticks.at(-1)!], ticks };
}
