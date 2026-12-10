import { describe, expect, it } from "vitest";
import { discountPctOf, needsApproval, priceIssueMessage, reviewPrices, type ReviewLine } from "./price-review";

const line = (over: Partial<ReviewLine> = {}): ReviewLine => ({ name: "ເຫຼັກກ່ອງ", qty: 10, unitPrice: 80000, listPrice: 80000, unitCost: 70000, ...over });

describe("reviewPrices", () => {
  it("list price, no discount → fine", () => {
    const r = reviewPrices([line()], 0, 5);
    expect([r.listTotal, r.total, r.discountPct, needsApproval(r)]).toEqual([800000, 800000, 0, false]);
  });

  it("price edit + bill discount add up; 5% is allowed, above is not", () => {
    expect(reviewPrices([line({ unitPrice: 78000 })], 20000, 5).discountPct).toBe(5);
    expect(needsApproval(reviewPrices([line({ unitPrice: 78000 })], 20000, 5))).toBe(false);
    const r = reviewPrices([line({ unitPrice: 78000 })], 28000, 5);
    expect(r.discountPct).toBe(6);
    expect(r.overLimit).toBe(true);
    expect(priceIssueMessage(r, 5)).toBe("ສ່ວນຫຼຸດລວມ 6% ເກີນ 5%");
  });

  it("raising one price offsets a discount on another", () => {
    const r = reviewPrices([line({ unitPrice: 88000 }), line({ name: "ລວດ", unitPrice: 72000 })], 0, 5);
    expect(r.discountPct).toBe(0);
  });

  it("below cost needs approval even under the % limit; message hides the cost", () => {
    const r = reviewPrices([line({ unitPrice: 69000, listPrice: 70000 })], 0, 5);
    expect(r.overLimit).toBe(false);
    expect(r.belowCost).toEqual(["ເຫຼັກກ່ອງ"]);
    expect(priceIssueMessage(r, 5)).toBe("ລາຄາ ເຫຼັກກ່ອງ ຕ່ຳກວ່າຕົ້ນທຶນ");
    expect(priceIssueMessage(r, 5)).not.toMatch(/70,?000/);
  });

  it("bill discount can push the whole bill below cost", () => {
    const r = reviewPrices([line({ listPrice: 72000, unitPrice: 72000 })], 30000, 50);
    expect(r.belowCost).toEqual([]);
    expect(r.billBelowCost).toBe(true);
    expect(priceIssueMessage(r, 50)).toBe("ຍອດບິນຕ່ຳກວ່າຕົ້ນທຶນ");
  });

  it("unknown cost (0) is not checked; 0% limit means any discount needs approval", () => {
    expect(reviewPrices([line({ unitCost: 0, unitPrice: 1 })], 0, 100).belowCost).toEqual([]);
    expect(reviewPrices([line()], 1000, 0).overLimit).toBe(true);
    expect(discountPctOf(0, 0)).toBe(0);
  });
});
