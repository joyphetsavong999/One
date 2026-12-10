import { describe, expect, it } from "vitest";
import { basePriceFor, priceTable, retailTierOf, unitPriceFor, type PriceSource } from "./pricing";

const p: PriceSource = {
  baseUnitId: "pc",
  sellPrice: "80000",
  priceWsCash: "72000",
  priceWsCredit: null,
  priceProject: "70000",
  units: [{ unitId: "bundle", factor: "10", sellPrice: "780000" }],
};

describe("pricing", () => {
  it("base price per tier, unset tier falls back to retail", () => {
    expect(basePriceFor(p, "RETAIL")).toBe("80000");
    expect(basePriceFor(p, "WHOLESALE_CASH")).toBe("72000");
    expect(basePriceFor(p, "WHOLESALE_CREDIT")).toBe("80000");
    expect(basePriceFor(p, "PROJECT")).toBe("70000");
  });

  it("unit price: retail uses the unit's own price, other tiers = base × factor", () => {
    expect(unitPriceFor(p, "bundle", "RETAIL")).toBe("780000");
    expect(unitPriceFor(p, "bundle", "WHOLESALE_CASH")).toBe("720000");
    expect(unitPriceFor(p, "bundle", "WHOLESALE_CREDIT")).toBe("780000");
    expect(unitPriceFor(p, "unknown", "WHOLESALE_CASH")).toBe("72000");
  });

  it("retail front never uses project prices", () => {
    expect(retailTierOf("PROJECT")).toBe("RETAIL");
    expect(retailTierOf("WHOLESALE_CASH")).toBe("WHOLESALE_CASH");
    expect(retailTierOf("WHOLESALE_CREDIT")).toBe("WHOLESALE_CREDIT");
    expect(retailTierOf(null)).toBe("RETAIL");
  });

  it("price table: base unit first, 3 tiers, no project, marks fallback", () => {
    const rows = priceTable(p);
    expect(rows.map((r) => r.unitId)).toEqual(["pc", "bundle"]);
    expect(Object.keys(rows[0].prices)).toEqual(["RETAIL", "WHOLESALE_CASH", "WHOLESALE_CREDIT"]);
    expect(rows[0].prices.WHOLESALE_CASH).toEqual({ price: 72000, fallback: false });
    expect(rows[0].prices.WHOLESALE_CREDIT).toEqual({ price: 80000, fallback: true });
    expect(rows[1].prices.RETAIL).toEqual({ price: 780000, fallback: false });
    expect(rows[1].prices.WHOLESALE_CASH.price).toBe(720000);
  });
});
