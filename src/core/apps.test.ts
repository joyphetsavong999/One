import { describe, expect, it } from "vitest";
import { APPS, appsFor, canAccessPath } from "./apps";
import { mergeAccess } from "./access/permissions";

const base = { owner: false, roleApps: [], rolePerms: [], userApps: [], userPerms: [] };

describe("app registry access", () => {
  it("manual is open to every logged-in user", () => {
    const none = mergeAccess(base);
    expect(appsFor(none).map((a) => a.key)).toEqual(["manual"]);
    expect(canAccessPath("/manual/retail", none)).toBe(true);
    expect(canAccessPath("/retail/pos", none)).toBe(false);
  });
  it("menu levels gate pages (driver page needs EDIT, payroll needs MANAGE)", () => {
    const viewer = mergeAccess({ ...base, roleApps: [{ app: "delivery", level: "VIEW" }, { app: "hr", level: "EDIT" }] });
    expect(canAccessPath("/delivery/trips", viewer)).toBe(true);
    expect(canAccessPath("/delivery/driver", viewer)).toBe(false);
    expect(canAccessPath("/hr/leave", viewer)).toBe(true);
    expect(canAccessPath("/hr/payroll", viewer)).toBe(false);
  });
});

describe("APP_KEYS ຂອງ domain", () => {
  it("ກົງກັບ APPS ຂອງ web (ລຳດັບດຽວກັນ)", async () => {
    const { APP_KEYS } = await import("@one/domain/apps");
    expect([...APP_KEYS]).toEqual(APPS.map((a) => a.key));
  });
});
