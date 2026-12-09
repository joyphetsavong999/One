import { describe, expect, it } from "vitest";
import { shiftDifference, summarizeShift } from "./summary";

describe("summarizeShift", () => {
  it("ຕັ້ງຕົ້ນ + ເງິນສົດຮັບ − ຄືນ; ເງິນໂອນບໍ່ນັບເຂົ້າລິ້ນຊັກ", () => {
    const s = summarizeShift(500000, [
      { method: "CASH", currency: "LAK", amount: 60000, amountForeign: null },
      { method: "TRANSFER", currency: "LAK", amount: 40000, amountForeign: null },
      { method: "CASH", currency: "THB", amount: 64000, amountForeign: 100 },
      { method: "CASH", currency: "LAK", amount: -10000, amountForeign: null }, // ຄືນເງິນ
    ]);
    expect(s.cashInLak).toBe(114000);
    expect(s.transferLak).toBe(40000);
    expect(s.expectedCash).toBe(614000);
    expect(s.cashByCurrency).toEqual({ LAK: 50000, THB: 100, USD: 0 });
  });

  it("ບໍ່ມີການຂາຍ → ເທົ່າກັບເງິນຕັ້ງຕົ້ນ", () => {
    expect(summarizeShift(200000, []).expectedCash).toBe(200000);
  });
});

describe("shiftDifference", () => {
  it("ຂາດ = ຕິດລົບ, ເກີນ = ບວກ", () => {
    expect(shiftDifference(614000, 600000)).toBe(-14000);
    expect(shiftDifference(614000, 615000)).toBe(1000);
    expect(shiftDifference(614000, 614000)).toBe(0);
  });
});
