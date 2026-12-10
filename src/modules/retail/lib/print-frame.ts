// ພິມບິນຈາກ POS ໂດຍບໍ່ອອກຈາກໜ້າ: ໂຫຼດໜ້າພິມໃນກອບທີ່ເບິ່ງບໍ່ເຫັນ (?autoprint=1)
// ໜ້າພິມເອີ້ນ window.print() + ເກັບສຳເນົາເອງ ແລ້ວແຈ້ງກັບມາ (one:printed) ໃຫ້ລຶບກອບ.
// ຕັ້ງຄ່າ (ເຈ້ຍ / ພິມອັດຕະໂນມັດ) ແລະບິນລ່າສຸດ ເກັບໃນ browser ຂອງເຄື່ອງນັ້ນ (ແຕ່ລະໂຕະອາດໃຊ້ເຄື່ອງພິມຕ່າງກັນ)

export type PosPaper = "receipt" | "invoice";
export type PosPrintPrefs = { paper: PosPaper; auto: boolean };
export type LastSale = { id: string; code: string; shiftId: string };

export const DEFAULT_PREFS: PosPrintPrefs = { paper: "receipt", auto: false };
const PREFS_KEY = "one.pos.print";
const lastKey = (userId: string) => `one.pos.lastSale.${userId}`;
const CHANGE_EVENT = "one:pos-print-store";

function read(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string | null) {
  try {
    if (value === null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, value);
  } catch {
    // ໂໝດສ່ວນຕົວ / ເຕັມ → ບໍ່ເກັບ (ໃຊ້ຄ່າເລີ່ມຕົ້ນ)
  }
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

/** ໃຊ້ກັບ useSyncExternalStore: ແຈ້ງເມື່ອຄ່າປ່ຽນ (ແຖບນີ້ ຫຼືແຖບອື່ນ) */
export function subscribePrintStore(cb: () => void) {
  window.addEventListener(CHANGE_EVENT, cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener(CHANGE_EVENT, cb);
    window.removeEventListener("storage", cb);
  };
}

export const prefsSnapshot = () => read(PREFS_KEY);
export const lastSaleSnapshot = (userId: string) => read(lastKey(userId));

export function parsePrefs(raw: string | null): PosPrintPrefs {
  if (!raw) return DEFAULT_PREFS;
  try {
    const v = JSON.parse(raw) as Partial<PosPrintPrefs>;
    return { paper: v.paper === "invoice" ? "invoice" : "receipt", auto: v.auto === true };
  } catch {
    return DEFAULT_PREFS;
  }
}

export function parseLastSale(raw: string | null): LastSale | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as LastSale;
    return v && typeof v.id === "string" && typeof v.code === "string" && typeof v.shiftId === "string" ? v : null;
  } catch {
    return null;
  }
}

export const savePrefs = (p: PosPrintPrefs) => write(PREFS_KEY, JSON.stringify(p));
export const saveLastSale = (userId: string, s: LastSale) => write(lastKey(userId), JSON.stringify(s));

/** URL ໜ້າພິມ (ພິມອັດຕະໂນມັດ) */
export const printUrl = (saleId: string, paper: PosPaper) =>
  `/sales/${encodeURIComponent(saleId)}/print?type=${paper}&autoprint=1`;

/** ພິມບິນໃນກອບທີ່ເບິ່ງບໍ່ເຫັນ. ລຶບກອບເມື່ອພິມແລ້ວ (ຫຼືຫຼັງ 2 ນາທີ) */
export function printSale(saleId: string, paper: PosPaper) {
  document.querySelectorAll("iframe[data-pos-print]").forEach((f) => f.remove());
  const frame = document.createElement("iframe");
  frame.dataset.posPrint = "1";
  frame.setAttribute("aria-hidden", "true");
  frame.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0;";
  frame.src = printUrl(saleId, paper);
  const cleanup = () => {
    window.removeEventListener("message", onMessage);
    window.clearTimeout(timer);
    // ລໍໜ້ອຍໜຶ່ງ ໃຫ້ໜ້າຕ່າງພິມປິດກ່ອນ
    window.setTimeout(() => frame.remove(), 500);
  };
  const onMessage = (e: MessageEvent) => {
    if (e.origin === window.location.origin && e.source === frame.contentWindow && (e.data as { type?: string })?.type === "one:printed") cleanup();
  };
  const timer = window.setTimeout(cleanup, 120_000);
  window.addEventListener("message", onMessage);
  document.body.appendChild(frame);
}
