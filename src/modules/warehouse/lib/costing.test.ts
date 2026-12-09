import { describe, expect, it } from "vitest";
import { weightedAverageCost } from "./costing";

describe("weightedAverageCost", () => {
  it("ຖ່ວງນ້ຳໜັກຕາມຈຳນວນ", () => {
    // (100 × 6,000 + 50 × 8,000) / 150 = 6,666.67
    expect(weightedAverageCost(100, 6000, 50, 400000)).toBeCloseTo(6666.67, 2);
  });
  it("ສະຕັອກເດີມ 0 → ຕົ້ນທຶນເທົ່າກັບຂອງທີ່ຮັບເຂົ້າ", () => {
    expect(weightedAverageCost(0, 5000, 10, 90000)).toBe(9000);
  });
  it("ສະຕັອກຕິດລົບ ໃຫ້ຖືວ່າ 0", () => {
    expect(weightedAverageCost(-5, 5000, 10, 90000)).toBe(9000);
  });
  it("ຮັບເຂົ້າ 0 → ຕົ້ນທຶນເດີມ", () => {
    expect(weightedAverageCost(10, 5000, 0, 0)).toBe(5000);
  });
});
