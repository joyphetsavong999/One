import { describe, expect, it } from "vitest";
import { nextEmployeeCode } from "./employee-code";

describe("nextEmployeeCode", () => {
  it("ເລີ່ມທີ່ E-000 ເມື່ອຍັງບໍ່ມີ", () => {
    expect(nextEmployeeCode([])).toBe("E-000");
  });
  it("ຕໍ່ຈາກເລກສູງສຸດ (ບໍ່ແມ່ນຈຳນວນ)", () => {
    expect(nextEmployeeCode(["E-000", "E-007", "E-002"])).toBe("E-008");
  });
  it("ບໍ່ສົນຕົວພິມນ້ອຍ ແລະລະຫັດຮູບແບບອື່ນ", () => {
    expect(nextEmployeeCode(["e-004", "DRIVER-1", "X"])).toBe("E-005");
  });
  it("ເກີນ 999 ຍັງເພີ່ມຕໍ່ໄດ້", () => {
    expect(nextEmployeeCode(["E-999"])).toBe("E-1000");
  });
});
