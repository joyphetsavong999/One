import { describe, expect, it } from "vitest";
import { previewCancel } from "./cancel";

const item = (over: Partial<{ qty: number; returnedQty: number; qtyBase: number; costBase: number }> = {}) => ({
  qty: 10,
  returnedQty: 0,
  qtyBase: 10,
  costBase: 6000,
  ...over,
});

describe("previewCancel", () => {
  it("unpaid credit bill: nothing to refund, whole debt cancelled", () => {
    const p = previewCancel({ total: 100000, paidAmount: 0, items: [item()] });
    expect([p.refund, p.debtCancelled, p.costUnreturned, p.backQtyBase]).toEqual([0, 100000, 60000, [10]]);
  });

  it("fully paid: refund everything", () => {
    const p = previewCancel({ total: 100000, paidAmount: 100000, items: [item()] });
    expect([p.refund, p.debtCancelled]).toEqual([100000, 0]);
  });

  it("partly paid: refund what was paid, cancel the rest of the debt", () => {
    const p = previewCancel({ total: 300000, paidAmount: 50000, items: [item()] });
    expect([p.refund, p.debtCancelled]).toEqual([50000, 250000]);
  });

  it("after a partial return: only the unreturned part goes back to stock", () => {
    const p = previewCancel({ total: 60000, paidAmount: 60000, items: [item({ returnedQty: 4 })] });
    expect(p.backQtyBase).toEqual([6]);
    expect(p.costUnreturned).toBe(36000);
    expect(p.refund).toBe(60000);
  });

  it("bundles: qtyBase is converted per line", () => {
    const p = previewCancel({ total: 1250000, paidAmount: 1250000, items: [item({ qty: 1, qtyBase: 10 }), item({ qty: 3, qtyBase: 3 })] });
    expect(p.backQtyBase).toEqual([10, 3]);
  });
});
