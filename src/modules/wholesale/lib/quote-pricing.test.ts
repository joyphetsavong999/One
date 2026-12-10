import { describe, expect, it } from "vitest";
import { itemForProduct, repriceItems, tierPriceOf, type QuoteProduct } from "./quote-pricing";

const p: QuoteProduct = {
  id: "p1",
  baseUnitId: "pc",
  baseUnit: { name: "ເສັ້ນ" },
  sellPrice: "100000",
  priceWsCash: "90000",
  priceWsCredit: null,
  priceProject: "70000",
  units: [{ unitId: "bd", factor: "10", sellPrice: "950000", unit: { name: "ມັດ" } }],
};

describe("quote pricing", () => {
  it("new line uses the customer's tier, including project prices for wholesale", () => {
    expect(itemForProduct(p, "WHOLESALE_CASH").unitPrice).toBe("90000");
    expect(itemForProduct(p, "PROJECT").unitPrice).toBe("70000");
    expect(itemForProduct(p, "RETAIL").unitPrice).toBe("100000");
    expect(itemForProduct(p, "WHOLESALE_CREDIT").unitPrice).toBe("100000"); // ບໍ່ໄດ້ຕັ້ງ → ຍ່ອຍ
  });

  it("bundle unit: tier base × factor; retail uses the unit's own price", () => {
    const o = itemForProduct(p, "WHOLESALE_CASH").unitOptions;
    expect(o.find((u) => u.unitId === "bd")?.sellPrice).toBe("900000");
    expect(itemForProduct(p, "RETAIL").unitOptions.find((u) => u.unitId === "bd")?.sellPrice).toBe("950000");
  });

  it("changing customer reprices every line and counts the changes (manual edits too)", () => {
    const items = [{ ...itemForProduct(p, "RETAIL", "20") }, { ...itemForProduct(p, "RETAIL", "1"), unitId: "bd", unitPrice: "940000" }];
    const r = repriceItems(items, [p], "WHOLESALE_CASH");
    expect(r.items.map((i) => i.unitPrice)).toEqual(["90000", "900000"]);
    expect(r.changed).toBe(2);
    expect(repriceItems(r.items, [p], "WHOLESALE_CASH").changed).toBe(0);
  });

  it("tier price of a line, for the 'below tier price' warning", () => {
    const it0 = { ...itemForProduct(p, "WHOLESALE_CASH", "5"), unitPrice: "85000" };
    expect(tierPriceOf(it0, [p], "WHOLESALE_CASH")).toBe(90000);
    expect(tierPriceOf({ ...it0, productId: "" }, [p], "WHOLESALE_CASH")).toBeNull();
  });
});
