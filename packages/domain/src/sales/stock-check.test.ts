import { describe, expect, it } from "vitest";
import { findShortages, needByProduct, shortageMessage } from "./stock-check";

const products = [
  { id: "a", name: "ເຫຼັກ 12", stockQty: "12", unitName: "ເສັ້ນ" },
  { id: "b", name: "ລວດ", stockQty: 100, unitName: "ກກ." },
];

describe("stock check", () => {
  it("sums bundle + loose pieces of the same product before checking", () => {
    const need = needByProduct([
      { productId: "a", qtyBase: 10 },
      { productId: "a", qtyBase: 3 },
      { productId: "b", qtyBase: 2.5 },
    ]);
    expect(need.get("a")).toBe(13);
    const s = findShortages(need, products, new Map());
    expect(s).toEqual([{ productId: "a", name: "ເຫຼັກ 12", unitName: "ເສັ້ນ", sellable: 12, need: 13 }]);
  });

  it("exactly the sellable quantity is fine", () => {
    expect(findShortages(needByProduct([{ productId: "a", qtyBase: 12 }]), products, new Map())).toEqual([]);
  });

  it("stock reserved by sales orders is not sellable", () => {
    const s = findShortages(needByProduct([{ productId: "b", qtyBase: 50 }]), products, new Map([["b", 60]]));
    expect(s[0]).toMatchObject({ productId: "b", sellable: 40, need: 50 });
  });

  it("decimals do not cause false shortages", () => {
    const need = needByProduct([
      { productId: "b", qtyBase: 0.1 },
      { productId: "b", qtyBase: 0.2 },
    ]);
    expect(findShortages(need, [{ id: "b", name: "ລວດ", stockQty: "0.3", unitName: "ກກ." }], new Map())).toEqual([]);
  });

  it("message: out of stock vs not enough (left never shown negative)", () => {
    expect(shortageMessage([{ productId: "a", name: "ເຫຼັກ 12", unitName: "ເສັ້ນ", sellable: -2, need: 90 }])).toBe("ສິນຄ້າໝົດ ຂາຍບໍ່ໄດ້: ເຫຼັກ 12");
    expect(
      shortageMessage([
        { productId: "a", name: "ເຫຼັກ 12", unitName: "ເສັ້ນ", sellable: 5, need: 90 },
        { productId: "b", name: "ລວດ", unitName: "ກກ.", sellable: 0, need: 1 },
      ])
    ).toBe("ສະຕັອກບໍ່ພໍ: ເຫຼັກ 12 — ພ້ອມຂາຍ 5 ເສັ້ນ, ຂາຍ 90 · ລວດ — ພ້ອມຂາຍ 0 ກກ., ຂາຍ 1");
  });
});
