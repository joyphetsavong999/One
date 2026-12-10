import { describe, expect, it } from "vitest";
import { parseReportDay, summarizeDay, type DaySale } from "./report";

const sale = (over: Partial<DaySale> = {}): DaySale => ({
  status: "COMPLETED",
  userId: "u1",
  userName: "A",
  subtotal: 100000,
  discount: 0,
  total: 100000,
  paidAmount: 100000,
  items: [{ productId: "p1", qty: 2, qtyBase: 2, returnedQty: 0, unitPrice: 50000, costBase: 30000 }],
  ...over,
});

describe("parseReportDay", () => {
  const now = new Date(2026, 11, 9, 18, 0);
  it("ວັນທີຖືກຕ້ອງ → ຊ່ວງ 1 ມື້", () => {
    const r = parseReportDay("2026-12-08", now)!;
    expect(r.from).toEqual(new Date(2026, 11, 8));
    expect(r.to).toEqual(new Date(2026, 11, 9));
  });
  it("ມື້ນີ້ຜ່ານ, ອະນາຄົດ / ຮູບແບບຜິດ / ວັນທີບໍ່ມີຈິງ → null", () => {
    expect(parseReportDay("2026-12-09", now)).not.toBeNull();
    expect(parseReportDay("2026-12-10", now)).toBeNull();
    expect(parseReportDay("2026-02-30", now)).toBeNull();
    expect(parseReportDay("09/12/2026", now)).toBeNull();
    expect(parseReportDay(undefined, now)).toBeNull();
  });
});

describe("summarizeDay", () => {
  it("ຍອດບິນ, ຕິດໜີ້, ຍົກເລີກ ແຍກກັນ", () => {
    const s = summarizeDay(
      [
        sale(),
        sale({ subtotal: 60000, discount: 10000, total: 50000, paidAmount: 20000 }),
        sale({ status: "CANCELLED", total: 30000 }),
      ],
      [],
      false
    );
    expect(s.totals).toEqual({
      bills: 2,
      subtotal: 160000,
      discount: 10000,
      total: 150000,
      avgPerBill: 75000,
      credit: 30000,
      cancelledBills: 1,
      cancelledTotal: 30000,
    });
  });

  it("ບໍ່ມີສິດເຫັນກຳໄລ → ບໍ່ມີ field ຕົ້ນທຶນ / ກຳໄລ", () => {
    const s = summarizeDay([sale()], [], false);
    expect("cost" in s.totals).toBe(false);
    expect("profit" in s.topProducts[0]).toBe(false);
    expect("profit" in s.byStaff[0]).toBe(false);
  });

  it("ກຳໄລ ແລະສິນຄ້າຂາຍດີ ບໍ່ນັບສ່ວນທີ່ຮັບຄືນ", () => {
    const s = summarizeDay(
      [sale({ total: 50000, items: [{ productId: "p1", qty: 2, qtyBase: 2, returnedQty: 1, unitPrice: 50000, costBase: 30000 }] })],
      [],
      true
    );
    expect(s.topProducts).toEqual([{ productId: "p1", qtyBase: 1, revenue: 50000, cost: 30000, profit: 20000 }]);
    expect(s.totals.cost).toBe(30000);
    expect(s.totals.profit).toBe(20000);
  });

  it("ເງິນ: ຂາຍມື້ນີ້ / ເກັບໜີ້ເກົ່າ / ຄືນເງິນ, ສະກຸນຕ່າງປະເທດນັບຕາມທີ່ຮັບ", () => {
    const s = summarizeDay(
      [],
      [
        { method: "CASH", currency: "LAK", amount: 50000, amountForeign: null, saleInDay: true },
        { method: "CASH", currency: "THB", amount: 64000, amountForeign: 100, saleInDay: true },
        { method: "TRANSFER", currency: "LAK", amount: 30000, amountForeign: null, saleInDay: true },
        { method: "CASH", currency: "LAK", amount: 20000, amountForeign: null, saleInDay: false },
        { method: "CASH", currency: "LAK", amount: -10000, amountForeign: null, saleInDay: true },
      ],
      false
    );
    expect(s.money.sale).toEqual({ totalLak: 144000, cashLak: 114000, transferLak: 30000, cashByCurrency: { LAK: 50000, THB: 100, USD: 0 } });
    expect(s.money.debt.cashLak).toBe(20000);
    expect(s.money.refund.cashLak).toBe(-10000);
    expect(s.money.net.totalLak).toBe(154000);
    expect(s.money.net.cashByCurrency.LAK).toBe(60000);
  });

  it("ຍອດຕາມພະນັກງານ ຮຽງຈາກຫຼາຍໄປໜ້ອຍ", () => {
    const s = summarizeDay([sale(), sale({ userId: "u2", userName: "B", total: 300000 })], [], false);
    expect(s.byStaff.map((x) => x.name)).toEqual(["B", "A"]);
  });
});
