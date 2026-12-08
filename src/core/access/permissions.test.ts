import { describe, expect, it } from "vitest";
import { NO_ACCESS, canApp, hasPermission, mergeAccess } from "./permissions";

const base = { owner: false, roleApps: [], rolePerms: [], userApps: [], userPerms: [] };

describe("mergeAccess", () => {
  it("ເອົາລະດັບສູງສຸດຈາກຫຼາຍກຸ່ມ + ລາຍຄົນ", () => {
    const a = mergeAccess({
      ...base,
      roleApps: [
        { app: "retail", level: "VIEW" },
        { app: "retail", level: "EDIT" },
        { app: "warehouse", level: "VIEW" },
      ],
      userApps: [{ app: "warehouse", level: "MANAGE" }],
    });
    expect(a.apps).toEqual({ retail: "EDIT", warehouse: "MANAGE" });
  });

  it("ລະດັບລາຍຄົນທີ່ຕ່ຳກວ່າ ບໍ່ຫຼຸດສິດຂອງກຸ່ມ", () => {
    const a = mergeAccess({
      ...base,
      roleApps: [{ app: "retail", level: "MANAGE" }],
      userApps: [{ app: "retail", level: "VIEW" }],
    });
    expect(a.apps.retail).toBe("MANAGE");
  });

  it("ສິດການກະທຳ: ໄດ້ຈາກກຸ່ມ ຫຼືລາຍຄົນ, ຖອນລາຍຄົນຊະນະ", () => {
    const a = mergeAccess({
      ...base,
      rolePerms: ["exec.viewProfit", "x.other"],
      userPerms: [
        { permission: "exec.viewProfit", allow: false },
        { permission: "y.extra", allow: true },
      ],
    });
    expect(a.perms).toEqual(["x.other", "y.extra"]);
  });
});

describe("canApp / hasPermission", () => {
  const staff = mergeAccess({
    ...base,
    roleApps: [
      { app: "retail", level: "EDIT" },
      { app: "warehouse", level: "VIEW" },
    ],
  });

  it("ກວດລະດັບ VIEW < EDIT < MANAGE", () => {
    expect(canApp(staff, "retail", "VIEW")).toBe(true);
    expect(canApp(staff, "retail", "EDIT")).toBe(true);
    expect(canApp(staff, "retail", "MANAGE")).toBe(false);
    expect(canApp(staff, "warehouse", "EDIT")).toBe(false);
    expect(canApp(staff, "accounting")).toBe(false);
  });

  it("OWNER ເຂົ້າໄດ້ທຸກແອັບ ແລະມີທຸກສິດ", () => {
    const owner = { ...NO_ACCESS, owner: true };
    expect(canApp(owner, "access", "MANAGE")).toBe(true);
    expect(hasPermission(owner, "exec.viewProfit")).toBe(true);
  });

  it("ບໍ່ມີສິດ = ເຂົ້າບໍ່ໄດ້", () => {
    expect(canApp(NO_ACCESS, "retail")).toBe(false);
    expect(hasPermission(NO_ACCESS, "exec.viewProfit")).toBe(false);
  });
});
