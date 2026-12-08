import { describe, expect, it } from "vitest";
import { poStatusAfterReceipt, remainingToReceive, reorderSuggestion } from "./po";

describe("purchase order rules", () => {
  it("remainingToReceive", () => {
    expect(remainingToReceive({ qty: 50, qtyReceived: 20 })).toBe(30);
    expect(remainingToReceive({ qty: 50, qtyReceived: 60 })).toBe(0);
  });
  it("status ORDERED → PARTIAL → RECEIVED", () => {
    expect(poStatusAfterReceipt([{ qty: 5, qtyReceived: 0 }])).toBe("ORDERED");
    expect(poStatusAfterReceipt([{ qty: 5, qtyReceived: 2 }, { qty: 3, qtyReceived: 0 }])).toBe("PARTIAL");
    expect(poStatusAfterReceipt([{ qty: 5, qtyReceived: 5 }, { qty: 3, qtyReceived: 3 }])).toBe("RECEIVED");
  });
});

describe("reorderSuggestion", () => {
  it("ບໍ່ມີຈຸດສັ່ງຊື້ ຫຼືມີພໍແລ້ວ → 0", () => {
    expect(reorderSuggestion(5, 0, 0)).toBe(0);
    expect(reorderSuggestion(8, 4, 10)).toBe(0);
  });
  it("ເຕີມໃຫ້ຮອດ 2 ເທົ່າຂອງຈຸດສັ່ງຊື້ ໂດຍນັບຂອງທີ່ກຳລັງສັ່ງ", () => {
    expect(reorderSuggestion(3, 2, 10)).toBe(15);
    expect(reorderSuggestion(-4, 0, 10)).toBe(20); // ສະຕັອກຕິດລົບ ຖືວ່າ 0
  });
});
