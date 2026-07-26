import { beforeEach, describe, expect, it } from "vitest";
import {
  _resetLoginRateLimit,
  isLoginLocked,
  LOGIN_LIMIT,
  recordLoginFail,
  recordLoginSuccess,
} from "./login-rate-limit";

beforeEach(() => _resetLoginRateLimit());

describe("login rate limit", () => {
  it("ຍັງບໍ່ລັອກ ເມື່ອຜິດຕໍ່າກວ່າ MAX_FAILS", () => {
    for (let i = 0; i < LOGIN_LIMIT.MAX_FAILS - 1; i++) {
      recordLoginFail("bob");
    }
    expect(isLoginLocked("bob")).toBe(false);
  });

  it("ລັອກ ເມື່ອຜິດຄົບ MAX_FAILS", () => {
    let locked = false;
    for (let i = 0; i < LOGIN_LIMIT.MAX_FAILS; i++) {
      locked = recordLoginFail("bob");
    }
    expect(locked).toBe(true);
    expect(isLoginLocked("bob")).toBe(true);
  });

  it("login ສຳເລັດ → reset ຕົວນັບ", () => {
    for (let i = 0; i < LOGIN_LIMIT.MAX_FAILS - 1; i++) recordLoginFail("bob");
    recordLoginSuccess("bob");
    expect(isLoginLocked("bob")).toBe(false);
    // ຫຼັງ reset ຕ້ອງຜິດຄົບ MAX ອີກຄັ້ງຈຶ່ງລັອກ
    for (let i = 0; i < LOGIN_LIMIT.MAX_FAILS - 1; i++) recordLoginFail("bob");
    expect(isLoginLocked("bob")).toBe(false);
  });

  it("ໝົດເວລາລັອກ → ປົດລັອກ", () => {
    const now = 1_000_000;
    for (let i = 0; i < LOGIN_LIMIT.MAX_FAILS; i++) recordLoginFail("bob", now);
    expect(isLoginLocked("bob", now)).toBe(true);
    // ຫຼັງ LOCK_MS + 1 → ບໍ່ລັອກ
    expect(isLoginLocked("bob", now + LOGIN_LIMIT.LOCK_MS + 1)).toBe(false);
  });

  it("ຄວາມຜິດຄົນລະ user ບໍ່ກ່ຽວກັນ", () => {
    for (let i = 0; i < LOGIN_LIMIT.MAX_FAILS; i++) recordLoginFail("bob");
    expect(isLoginLocked("bob")).toBe(true);
    expect(isLoginLocked("alice")).toBe(false);
  });
});
