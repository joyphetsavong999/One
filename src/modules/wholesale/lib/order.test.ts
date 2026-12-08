import { describe, expect, it } from "vitest";
import { orderStatusAfter, remainingQty } from "./order";

describe("sales order rules", () => {
  it("remainingQty = ສັ່ງ − ອອກບິນແລ້ວ (ບໍ່ຕິດລົບ)", () => {
    expect(remainingQty({ qty: 10, deliveredQty: 4 })).toBe(6);
    expect(remainingQty({ qty: 10, deliveredQty: 12 })).toBe(0);
  });
  it("ສະຖານະ OPEN → PARTIAL → DELIVERED", () => {
    expect(orderStatusAfter([{ qty: 10, deliveredQty: 0 }, { qty: 5, deliveredQty: 0 }])).toBe("OPEN");
    expect(orderStatusAfter([{ qty: 10, deliveredQty: 10 }, { qty: 5, deliveredQty: 0 }])).toBe("PARTIAL");
    expect(orderStatusAfter([{ qty: 10, deliveredQty: 10 }, { qty: 5, deliveredQty: 5 }])).toBe("DELIVERED");
  });
});
