import { describe, expect, it } from "vitest";
import { movedDuringCount, summarizeCount } from "./count";

describe("summarizeCount", () => {
  it("ນັບສະເພາະລາຍການທີ່ໃສ່ຈຳນວນ, ແຍກຂາດ/ເກີນ", () => {
    const s = summarizeCount([
      { systemQty: 10, countedQty: 10 },
      { systemQty: 10, countedQty: 7 },
      { systemQty: 5, countedQty: 6 },
      { systemQty: 3, countedQty: null },
    ]);
    expect(s).toEqual({ total: 4, counted: 3, differing: 2, plus: 1, minus: -3 });
  });
  it("ໃຊ້ສະຕັອກປັດຈຸບັນ ຖ້າມີ", () => {
    expect(summarizeCount([{ systemQty: 10, currentQty: 8, countedQty: 8 }]).differing).toBe(0);
  });
});

describe("movedDuringCount", () => {
  it("ສະຕັອກປ່ຽນຫຼັງເລີ່ມນັບ", () => {
    expect(movedDuringCount({ systemQty: 10, currentQty: 8 })).toBe(true);
    expect(movedDuringCount({ systemQty: 10, currentQty: 10 })).toBe(false);
  });
});
