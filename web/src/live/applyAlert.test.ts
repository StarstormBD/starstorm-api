import { describe, expect, it } from "vitest";
import type { Alert, AlertPage } from "../api/types";
import { applyAlert } from "./applyAlert";

const alert = (repo: string, time: string, fields: Partial<Alert> = {}): Alert => ({
  _id: `${repo}|2025-03-12T${time}:00Z`,
  repo,
  status: "closed",
  start: `2025-03-12T${time}:00Z`,
  ...fields,
});

const repos = (page: AlertPage) => page.items.map((item) => item.repo);
const page: AlertPage = {
  items: [alert("a/active", "09:00", { status: "active" }), alert("b/new", "12:00"), alert("c/old", "08:00")],
  total: 3,
};

describe("applyAlert", () => {
  it("puts a new active alert on top", () => {
    const next = applyAlert(page, alert("d/opened", "12:05", { status: "active" }), {}, 100);
    expect(repos(next)).toEqual(["d/opened", "a/active", "b/new", "c/old"]);
    expect(next.total).toBe(4);
  });

  it("replaces a row by its _id", () => {
    const next = applyAlert(page, alert("b/new", "12:00", { reason: "A tool." }), {}, 100);
    expect(repos(next)).toEqual(repos(page));
    expect(next.items[1]?.reason).toBe("A tool.");
    expect(next.total).toBe(3);
  });

  it("moves an alert that closes below the active ones, to its place by start", () => {
    expect(repos(applyAlert(page, alert("a/active", "09:00"), {}, 100))).toEqual(["b/new", "a/active", "c/old"]);
  });

  it("removes an alert that no longer matches the filters, and ignores one that never did", () => {
    const active: AlertPage = { items: [page.items[0]!], total: 1 };
    expect(applyAlert(active, alert("a/active", "09:00"), { status: "active" }, 100)).toEqual({ items: [], total: 0 });
    expect(applyAlert(active, alert("z/z", "10:00"), { status: "active" }, 100)).toEqual(active);
  });

  it("treats an alert without a category as unexplained", () => {
    const unexplained: AlertPage = { items: [alert("b/new", "12:00")], total: 1 };
    const answered = alert("b/new", "12:00", { category: "dev_tool" });
    expect(applyAlert(unexplained, answered, { category: "unexplained" }, 100).items).toEqual([]);
  });

  it("keeps the list within its limit but counts every alert", () => {
    const next = applyAlert({ ...page, total: 255 }, alert("d/opened", "12:05"), {}, 3);
    expect(next.items).toHaveLength(3);
    expect(next.total).toBe(256);
  });
});
