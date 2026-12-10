import { describe, expect, it } from "vitest";
import { allocateFifo, splitForeign } from "./allocate";

const bills = [
  { saleId: "b", createdAt: "2026-12-05T10:00:00Z", outstanding: 3000 },
  { saleId: "a", createdAt: "2026-12-01T10:00:00Z", outstanding: 5000 },
  { saleId: "c", createdAt: "2026-12-08T10:00:00Z", outstanding: 2000 },
];

describe("allocateFifo", () => {
  it("ຕັດບິນເກົ່າສຸດກ່ອນ; ບິນສຸດທ້າຍຈ່າຍບາງສ່ວນ", () => {
    expect(allocateFifo(bills, 6000)).toEqual({
      allocations: [
        { saleId: "a", amount: 5000 },
        { saleId: "b", amount: 1000 },
      ],
      applied: 6000,
      change: 0,
    });
  });
  it("ຈ່າຍເກີນຍອດຄ້າງທັງໝົດ → ເງິນທອນ", () => {
    const r = allocateFifo(bills, 12000);
    expect([r.applied, r.change, r.allocations.length]).toEqual([10000, 2000, 3]);
  });
  it("ເສດສະຕາງ ບໍ່ເພີ້ຍ", () => {
    const r = allocateFifo([{ saleId: "x", createdAt: "2026-12-01", outstanding: 0.3 }, { saleId: "y", createdAt: "2026-12-02", outstanding: 0.3 }], 0.45);
    expect(r.allocations).toEqual([
      { saleId: "x", amount: 0.3 },
      { saleId: "y", amount: 0.15 },
    ]);
  });
  it("ຈຳນວນ 0 ຫຼືບໍ່ມີບິນ → ບໍ່ຕັດ", () => {
    expect(allocateFifo(bills, 0).allocations).toEqual([]);
    expect(allocateFifo([], 500)).toEqual({ allocations: [], applied: 0, change: 500 });
  });
});

describe("splitForeign", () => {
  it("ແບ່ງຕາມສັດສ່ວນ ລວມເທົ່າສ່ວນທີ່ໃຊ້ (ສ່ວນທີ່ເຫຼືອ = ເງິນທອນ)", () => {
    // ຮັບ 100 THB = 64,000 ກີບ; ໃຊ້ຕັດໜີ້ 48,000 (30,000 + 18,000) → ໃຊ້ 75 THB
    const parts = splitForeign([30000, 18000], 64000, 100);
    expect(parts).toEqual([46.87, 28.13]);
    expect(parts.reduce((s, x) => s + x, 0)).toBeCloseTo(75, 2);
  });
});

describe("agingBuckets", () => {
  it("ແບ່ງຕາມອາຍຸບິນ", async () => {
    const { agingBuckets } = await import("./allocate");
    const now = new Date("2026-12-09T12:00:00Z");
    expect(
      agingBuckets(
        [
          { saleId: "1", createdAt: "2026-12-01T00:00:00Z", outstanding: 100 },
          { saleId: "2", createdAt: "2026-10-20T00:00:00Z", outstanding: 200 },
          { saleId: "3", createdAt: "2026-09-01T00:00:00Z", outstanding: 300 },
        ],
        now
      )
    ).toEqual({ d0_30: 100, d31_60: 200, d61: 300 });
  });
});
