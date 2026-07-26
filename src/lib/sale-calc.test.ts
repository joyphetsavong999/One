import { describe, expect, it } from "vitest";
import {
  computeChange,
  computeReceivedLak,
  computeShortfall,
  computeSubtotal,
  computeTotal,
} from "./sale-calc";

const rates = { THB: 500, USD: 21000 };

describe("computeSubtotal", () => {
  it("ຄິດ Σ ຈຳນວນ × ລາຄາ", () => {
    expect(
      computeSubtotal([
        { qty: 2, unitPrice: 100000 },
        { qty: 3, unitPrice: 50000 },
      ])
    ).toBe(350000);
  });

  it("ຮັບ string ໄດ້ ແລະ ຊ່ອງວ່າງ = 0", () => {
    expect(computeSubtotal([{ qty: "2", unitPrice: "1500" }])).toBe(3000);
    expect(computeSubtotal([{ qty: "", unitPrice: "1500" }])).toBe(0);
  });

  it("ກະຕ່າວ່າງ = 0", () => {
    expect(computeSubtotal([])).toBe(0);
  });
});

describe("computeTotal", () => {
  it("ຫັກສ່ວນຫຼຸດ", () => {
    expect(computeTotal(100000, 15000)).toBe(85000);
  });

  it("ສ່ວນຫຼຸດຫຼາຍກວ່າຍอด → 0 (ບໍ່ຕິດລົບ)", () => {
    expect(computeTotal(50000, 80000)).toBe(0);
  });

  it("ບໍ່ມີສ່ວນຫຼຸດ", () => {
    expect(computeTotal(50000, "")).toBe(50000);
  });
});

describe("computeReceivedLak", () => {
  it("ແປງບາດ/ໂດລາ ເປັນ LAK ຕາມເຣດ", () => {
    expect(
      computeReceivedLak(
        [
          { amount: 100000, currency: "LAK" },
          { amount: 100, currency: "THB" }, // 100 × 500 = 50000
          { amount: 1, currency: "USD" }, // 1 × 21000 = 21000
        ],
        rates
      )
    ).toBe(171000);
  });

  it("ບໍ່ມີການຈ່າຍ = 0", () => {
    expect(computeReceivedLak([], rates)).toBe(0);
  });
});

describe("computeChange / computeShortfall", () => {
  it("ຈ່າຍເກີນ → ມີເງິນທອນ, ບໍ່ຕິດໜີ້", () => {
    expect(computeChange(120000, 100000)).toBe(20000);
    expect(computeShortfall(120000, 100000)).toBe(0);
  });

  it("ຈ່າຍບໍ່ຄົບ → ບໍ່ມີເງິນທອນ, ຕິດໜີ້ສ່ວນຕ່າງ", () => {
    expect(computeChange(70000, 100000)).toBe(0);
    expect(computeShortfall(70000, 100000)).toBe(30000);
  });

  it("ຈ່າຍພໍດີ → ທັງສອງ = 0", () => {
    expect(computeChange(100000, 100000)).toBe(0);
    expect(computeShortfall(100000, 100000)).toBe(0);
  });
});
