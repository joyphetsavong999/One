import { describe, expect, it } from "vitest";
import { previewReturn } from "./returns";

describe("previewReturn", () => {
  it("ບິນຈ່າຍຄົບ → ຄືນເງິນເທົ່າມູນຄ່າທີ່ຄືນ", () => {
    expect(previewReturn({ subtotal: 100000, discount: 0, total: 100000, paidAmount: 100000 }, [{ unitPrice: 10000, qty: 4 }])).toEqual({
      returnAmount: 40000,
      newSubtotal: 60000,
      newTotal: 60000,
      refund: 40000,
      newPaid: 60000,
      debtReduction: 0,
    });
  });
  it("ບິນຕິດໜີ້ທັງໝົດ → ຫຼຸດໜີ້ ບໍ່ມີເງິນຄືນ", () => {
    const p = previewReturn({ subtotal: 100000, discount: 0, total: 100000, paidAmount: 0 }, [{ unitPrice: 30000, qty: 1 }]);
    expect([p.refund, p.debtReduction, p.newTotal]).toEqual([0, 30000, 70000]);
  });
  it("ຈ່າຍບາງສ່ວນ → ຫຼຸດໜີ້ກ່ອນ ແລ້ວຄືນສ່ວນທີ່ເກີນ", () => {
    const p = previewReturn({ subtotal: 100000, discount: 0, total: 100000, paidAmount: 80000 }, [{ unitPrice: 50000, qty: 1 }]);
    expect([p.newTotal, p.refund, p.debtReduction]).toEqual([50000, 30000, 20000]);
  });
  it("ສ່ວນຫຼຸດເກີນຍອດທີ່ເຫຼືອ → ຍອດບິນບໍ່ຕິດລົບ", () => {
    const p = previewReturn({ subtotal: 50000, discount: 20000, total: 30000, paidAmount: 30000 }, [{ unitPrice: 40000, qty: 1 }]);
    expect([p.newTotal, p.refund]).toEqual([0, 30000]);
  });
});
