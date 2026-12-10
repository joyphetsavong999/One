import { describe, expect, it } from "vitest";
import { matchCustomer, normalizePhone, quickCustomerPrefill } from "./customer-search";

const c = { name: "ຮ້ານ ສົມໃຈ ວັດສະດຸ", phone: "020 5555-1234" };

describe("customer search", () => {
  it("normalizes Lao phone numbers", () => {
    expect(normalizePhone("020 5555-1234")).toBe("02055551234");
    expect(normalizePhone("+856 20 5555 1234")).toBe("02055551234");
    expect(normalizePhone(null)).toBe("");
  });

  it("matches part of the name, every word, any case", () => {
    expect(matchCustomer("ສົມໃຈ", c)).toBe(true);
    expect(matchCustomer("ຮ້ານ ວັດສະດຸ", c)).toBe(true);
    expect(matchCustomer("ສົມໃຈ ເຫຼັກ", c)).toBe(false);
    expect(matchCustomer("ABC", { name: "abc steel", phone: null })).toBe(true);
    expect(matchCustomer("  ", c)).toBe(true);
  });

  it("matches phone digits regardless of spaces, dashes or +856", () => {
    expect(matchCustomer("5555", c)).toBe(true);
    expect(matchCustomer("55551234", c)).toBe(true);
    expect(matchCustomer("5555 1234", c)).toBe(true);
    expect(matchCustomer("+856 20 5555", c)).toBe(true);
    expect(matchCustomer("9999", c)).toBe(false);
    expect(matchCustomer("12", c)).toBe(false); // ສັ້ນເກີນ ບໍ່ຖືເປັນເບີ
  });

  it("prefill: digits go to phone, text goes to name", () => {
    expect(quickCustomerPrefill("020 5555 1234")).toEqual({ name: "", phone: "020 5555 1234" });
    expect(quickCustomerPrefill(" ສົມໃຈ ")).toEqual({ name: "ສົມໃຈ", phone: "" });
  });
});
