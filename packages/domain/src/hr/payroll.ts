// logic ລ້ວນຂອງ HR: ນັບມື້ລາ, ຄິດເງິນເດືອນ (ທົດສອບໃນ payroll.test.ts)

/** ມື້ເຮັດວຽກຕໍ່ເດືອນ — ໃຊ້ຫານເງິນເດືອນເພື່ອຫັກມື້ລາບໍ່ຮັບເງິນ */
export const WORK_DAYS_PER_MONTH = 26;

const DAY = 86_400_000;
const utc = (d: Date) => Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());

/** ນັບມື້ເຮັດວຽກ (ບໍ່ນັບວັນອາທິດ) ລະຫວ່າງ start–end ລວມທັງສອງວັນ. ຮັບ Date ທີ່ເປັນ UTC midnight (@db.Date) */
export function workingDays(start: Date, end: Date): number {
  let n = 0;
  for (let t = utc(start); t <= utc(end); t += DAY) if (new Date(t).getUTCDay() !== 0) n++;
  return n;
}

/** ມື້ລາບໍ່ຮັບເງິນທີ່ຕົກໃນເດືອນ (year, month 1–12) */
export function unpaidDaysInMonth(leaves: { startDate: Date; endDate: Date }[], year: number, month: number): number {
  const first = new Date(Date.UTC(year, month - 1, 1));
  const last = new Date(Date.UTC(year, month, 0));
  let n = 0;
  for (const l of leaves) {
    const s = utc(l.startDate) > utc(first) ? l.startDate : first;
    const e = utc(l.endDate) < utc(last) ? l.endDate : last;
    if (utc(s) <= utc(e)) n += workingDays(s, e);
  }
  return n;
}

const r2 = (n: number) => Math.round(n * 100) / 100;

/** ຮັບສຸດທິ = ພື້ນຖານ − ພື້ນຖານ/26 × ມື້ລາບໍ່ຮັບເງິນ + ເງິນເພີ່ມ − ເງິນຫັກ (ບໍ່ຕ່ຳກວ່າ 0) */
export function netPay(p: { base: number; unpaidDays: number; additions: number; deductions: number }): number {
  const unpaid = r2((p.base / WORK_DAYS_PER_MONTH) * Math.min(p.unpaidDays, WORK_DAYS_PER_MONTH));
  return Math.max(0, r2(p.base - unpaid + p.additions - p.deductions));
}

/** ວັນທີ "ມື້ນີ້" ຕາມເວລາທ້ອງຖິ່ນຂອງເຊີບເວີ ເປັນ UTC midnight (ໃຊ້ກັບຖັນ @db.Date) */
export function dateOnly(d = new Date()): Date {
  return new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
}
