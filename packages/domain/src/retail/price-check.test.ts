import { describe, expect, it } from "vitest";
import { splitTerms, stockBreakdown } from "./price-check";

describe("stockBreakdown", () => {
  const units = [
    { name: "ມັດ", factor: 100 },
    { name: "ແພັກ", factor: 10 },
  ];

  it("sellable = on hand − reserved, expressed in the largest unit", () => {
    const s = stockBreakdown(300, 50, 20, units);
    expect(s.sellable).toBe(250);
    expect(s.big).toEqual({ unitName: "ມັດ", factor: 100, whole: 2, rest: 50 });
    expect(s.low).toBe(false);
    expect(s.out).toBe(false);
  });

  it("no big unit when less than one of it", () => {
    expect(stockBreakdown(80, 0, 0, units).big).toBeNull();
    expect(stockBreakdown(80, 0, 0, []).big).toBeNull();
  });

  it("low and out flags", () => {
    expect(stockBreakdown(15, 0, 20, units).low).toBe(true);
    expect(stockBreakdown(15, 0, 0, units).low).toBe(false);
    const out = stockBreakdown(10, 12, 20, units);
    expect(out.sellable).toBe(-2);
    expect(out.out).toBe(true);
    expect(out.low).toBe(false);
  });

  it("keeps decimals stable", () => {
    const s = stockBreakdown(12.5, 0.1, 0, [{ name: "ມ້ວນ", factor: 2.5 }]);
    expect(s.sellable).toBe(12.4);
    expect(s.big).toEqual({ unitName: "ມ້ວນ", factor: 2.5, whole: 4, rest: 2.4 });
  });
});

describe("splitTerms", () => {
  it("splits on whitespace, dedupes, caps at 5", () => {
    expect(splitTerms("  ກ່ອງ   25 ")).toEqual(["ກ່ອງ", "25"]);
    expect(splitTerms("a a b")).toEqual(["a", "b"]);
    expect(splitTerms("1 2 3 4 5 6 7")).toHaveLength(5);
  });
});
