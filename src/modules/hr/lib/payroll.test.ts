import { describe, expect, it } from "vitest";
import { dateOnly, netPay, unpaidDaysInMonth, workingDays } from "./payroll";

const d = (s: string) => new Date(`${s}T00:00:00Z`);

describe("hr payroll logic", () => {
  it("counts working days without Sundays", () => {
    // 2026-12-06 is a Sunday
    expect(workingDays(d("2026-12-05"), d("2026-12-07"))).toBe(2);
    expect(workingDays(d("2026-12-07"), d("2026-12-07"))).toBe(1);
    expect(workingDays(d("2026-12-08"), d("2026-12-07"))).toBe(0);
  });
  it("clips unpaid leave to the month", () => {
    const leaves = [{ startDate: d("2026-11-28"), endDate: d("2026-12-02") }, { startDate: d("2026-12-31"), endDate: d("2027-01-03") }];
    // Dec 1–2 (Tue, Wed) = 2, Dec 31 = 1
    expect(unpaidDaysInMonth(leaves, 2026, 12)).toBe(3);
  });
  it("computes net pay", () => {
    expect(netPay({ base: 2_600_000, unpaidDays: 2, additions: 100_000, deductions: 50_000 })).toBe(2_450_000);
    expect(netPay({ base: 1_000_000, unpaidDays: 40, additions: 0, deductions: 0 })).toBe(0);
  });
  it("dateOnly returns UTC midnight", () => {
    expect(dateOnly(new Date(2026, 11, 9, 23, 30)).toISOString()).toBe("2026-12-09T00:00:00.000Z");
  });
});
