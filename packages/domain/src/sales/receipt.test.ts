import { describe, expect, it } from "vitest";
import { receiptSummary, type ReceiptPaymentInput } from "./receipt";

const at = "2026-12-10T10:00:00.000Z";
const pay = (over: Partial<ReceiptPaymentInput>): ReceiptPaymentInput => ({
  method: "CASH",
  currency: "LAK",
  amount: 0,
  amountForeign: null,
  exchangeRate: null,
  tendered: null,
  paidAt: at,
  ...over,
});

describe("receiptSummary", () => {
  it("cash with change: shows what was handed over", () => {
    const s = receiptSummary({ createdAt: at, total: 90000, paidAmount: 90000, changeLak: 10000, payments: [pay({ amount: 90000, tendered: 100000 })] });
    expect(s.atSale).toHaveLength(1);
    expect(s.atSale[0].lak).toBe(100000);
    expect([s.received, s.change, s.outstanding]).toEqual([100000, 10000, 0]);
  });

  it("split cash + transfer, no change", () => {
    const s = receiptSummary({
      createdAt: at,
      total: 1200000,
      paidAmount: 1200000,
      changeLak: 0,
      payments: [pay({ amount: 1000000, tendered: 1000000 }), pay({ method: "TRANSFER", amount: 200000, tendered: 200000 })],
    });
    expect(s.atSale.map((l) => [l.method, l.lak])).toEqual([["CASH", 1000000], ["TRANSFER", 200000]]);
    expect([s.received, s.change]).toEqual([1200000, 0]);
  });

  it("USD with change: shows 5 $ handed over, not the prorated amount", () => {
    const s = receiptSummary({
      createdAt: at,
      total: 100000,
      paidAmount: 100000,
      changeLak: 9000,
      payments: [pay({ currency: "USD", amount: 100000, amountForeign: 4.59, exchangeRate: 21800, tendered: 5 })],
    });
    expect(s.atSale[0]).toMatchObject({ currency: "USD", foreign: 5, rate: 21800, lak: 109000 });
    expect([s.received, s.change]).toEqual([109000, 9000]);
  });

  it("credit sale: outstanding, later debt payments listed separately", () => {
    const s = receiptSummary({
      createdAt: at,
      total: 300000,
      paidAmount: 150000,
      changeLak: 0,
      payments: [pay({ amount: 50000, tendered: 50000 }), pay({ amount: 100000, paidAt: "2026-12-12T09:00:00.000Z" })],
    });
    expect(s.atSale).toHaveLength(1);
    expect(s.later).toHaveLength(1);
    expect(s.later[0].lak).toBe(100000);
    expect([s.received, s.outstanding]).toEqual([50000, 150000]);
  });

  it("old bills without tendered / change fall back to applied amounts", () => {
    const s = receiptSummary({
      createdAt: at,
      total: 100000,
      paidAmount: 100000,
      changeLak: undefined,
      payments: [pay({ currency: "THB", amount: 100000, amountForeign: 156.25, exchangeRate: 640 })],
    });
    expect(s.atSale[0]).toMatchObject({ foreign: 156.25, lak: 100000 });
    expect([s.received, s.change]).toEqual([100000, 0]);
  });
});
