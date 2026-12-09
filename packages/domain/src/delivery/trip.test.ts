import { describe, expect, it } from "vitest";
import { isTripFinished, mapsLink, saleWeight, sequenceStops } from "./trip";

describe("delivery trip logic", () => {
  it("saleWeight prefers actual weight, else qty × weight/unit", () => {
    expect(saleWeight([{ qtyBase: 10, weightPerUnit: 5 }, { qtyBase: 3, weightActual: 7.5, weightPerUnit: 99 }])).toBe(57.5);
    expect(saleWeight([{ qtyBase: 4, weightPerUnit: null }])).toBe(0);
  });
  it("trip finishes only when no stop is pending", () => {
    expect(isTripFinished([])).toBe(false);
    expect(isTripFinished([{ status: "DELIVERED" }, { status: "PENDING" }])).toBe(false);
    expect(isTripFinished([{ status: "DELIVERED" }, { status: "FAILED" }])).toBe(true);
  });
  it("sequences stops and drops duplicates", () => {
    expect(sequenceStops(["a", "b", "a", "c"])).toEqual([
      { saleId: "a", seq: 1 },
      { saleId: "b", seq: 2 },
      { saleId: "c", seq: 3 },
    ]);
  });
  it("encodes address for maps", () => {
    expect(mapsLink("ບ້ານ ໂພນໄຊ")).toContain("query=%E0");
  });
});
