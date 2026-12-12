import { expect, it } from "vitest";
import { fromZero } from "./chartStyle";

it("gives a value axis round steps that reach the highest value", () => {
  expect(fromZero(172).ticks).toEqual([0, 50, 100, 150, 200]);
  expect(fromZero(30).ticks).toEqual([0, 10, 20, 30]);
  expect(fromZero(11_816).ticks).toEqual([0, 5_000, 10_000, 15_000]);
  expect(fromZero(0.037).ticks).toEqual([0, 0.01, 0.02, 0.03, 0.04]);
  expect(fromZero(3).ticks).toEqual([0, 1, 2, 3]);
  expect(fromZero(0).domain).toEqual([0, 1]);
});
