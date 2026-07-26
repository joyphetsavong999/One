import { describe, expect, it } from "vitest";
import {
  formatMoney,
  formatMoneyWithSymbol,
  formatQty,
  toLak,
} from "./currency";

describe("formatMoney", () => {
  it("ໃສ່ເຄື່ອງໝາຍຈຸດ ພັນ", () => {
    expect(formatMoney(1250000)).toBe("1,250,000");
    expect(formatMoney("1250000")).toBe("1,250,000");
  });

  it("ປັດເສດ 2 ຕຳແໜ່ງ", () => {
    expect(formatMoney(1234.567)).toBe("1,234.57");
  });
});

describe("formatMoneyWithSymbol", () => {
  it("ຕໍ່ທ້າຍດ້ວຍສັນຍາລັກສະກຸນ", () => {
    expect(formatMoneyWithSymbol(1000, "LAK")).toBe("1,000 ₭");
    expect(formatMoneyWithSymbol(1000, "THB")).toBe("1,000 ฿");
    expect(formatMoneyWithSymbol(1000, "USD")).toBe("1,000 $");
  });
});

describe("formatQty", () => {
  it("ຕັດ .0000 ອອກ ແຕ່ເກັບ 4 ຕຳແໜ່ງເມື່ອຈຳເປັນ", () => {
    expect(formatQty(5)).toBe("5");
    expect(formatQty(2.5)).toBe("2.5");
    expect(formatQty(0.1234)).toBe("0.1234");
  });
});

describe("toLak", () => {
  it("ແປງຕ່າງປະເທດ → LAK ຕາມເຣດ", () => {
    expect(toLak(100, 500)).toBe(50000);
    expect(toLak(1, 21000)).toBe(21000);
  });

  it("ປັດ 2 ຕຳແໜ່ງ (ຕັດຕຳແໜ່ງທີ 3)", () => {
    expect(toLak(1, 0.333)).toBe(0.33);
    expect(toLak(1, 0.338)).toBe(0.34);
  });
});
