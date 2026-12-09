// ຊ່ວງວັນທີຈາກ query string (yyyy-mm-dd) — `to` ລວມວັນສຸດທ້າຍ (ສົ່ງກັບເປັນ toExclusive)
import { addDays, format, isValid, parseISO, startOfMonth } from "date-fns";

function parse(v: string | undefined): Date | null {
  if (!v || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return null;
  const d = parseISO(v);
  return isValid(d) ? d : null;
}

export function dateRange(sp: { from?: string; to?: string }, now = new Date()) {
  const to = parse(sp.to) ?? new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const from = parse(sp.from) ?? startOfMonth(to);
  return { from, to, toExclusive: addDays(to, 1), fromStr: format(from, "yyyy-MM-dd"), toStr: format(to, "yyyy-MM-dd") };
}
