// ຈຳກັດຈຳນວນຄັ້ງ login ຜິດ (ກັນເດົາລະຫັດຜ່ານ / brute force)
// ເກັບໃນໜ່ວຍຄວາມຈຳ (in-memory) — ພຽງພໍສຳລັບເຊີບເວີໂຕດຽວ (self-host).
// ຫຼັງຜິດ MAX_FAILS ຄັ້ງໃນ WINDOW → ລັອກ LOCK_MS. ສຳເລັດ → reset.
const MAX_FAILS = 8;
const WINDOW_MS = 15 * 60 * 1000; // ນັບຄວາມຜິດພາຍໃນ 15 ນາທີ
const LOCK_MS = 15 * 60 * 1000; // ລັອກ 15 ນາທີ

type Entry = { fails: number; firstAt: number; lockedUntil: number };
const store = new Map<string, Entry>();

/** key ປົກກະຕິ = username (ตัวพิมพ์เล็ก) */
export function isLoginLocked(key: string, now: number = Date.now()): boolean {
  const e = store.get(key);
  if (!e) return false;
  if (e.lockedUntil > now) return true;
  // ໝົດເວລາລັອກ / ໝົດ window → ລ້າງ
  if (e.lockedUntil !== 0 && e.lockedUntil <= now) store.delete(key);
  return false;
}

/** ບັນທຶກ login ຜິດ 1 ຄັ້ງ → คืน true ຖ້າຫາກຖືກລັອກຫຼັງຄັ້ງນີ້ */
export function recordLoginFail(key: string, now: number = Date.now()): boolean {
  const e = store.get(key);
  if (!e || now - e.firstAt > WINDOW_MS) {
    store.set(key, { fails: 1, firstAt: now, lockedUntil: 0 });
    return false;
  }
  e.fails += 1;
  if (e.fails >= MAX_FAILS) {
    e.lockedUntil = now + LOCK_MS;
    return true;
  }
  return false;
}

/** login ສຳເລັດ → reset ຕົວນັບ */
export function recordLoginSuccess(key: string): void {
  store.delete(key);
}

/** ສຳລັບ test — ລ້າງທັງໝົດ */
export function _resetLoginRateLimit(): void {
  store.clear();
}

export const LOGIN_LIMIT = { MAX_FAILS, WINDOW_MS, LOCK_MS };
