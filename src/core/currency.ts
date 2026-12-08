// ສະກຸນຫຼັກຂອງລະບົບ = LAK (ກີບ) — ທຸກລາຄາ/ຍອດບິນເກັບເປັນ LAK
export type CurrencyCode = "LAK" | "THB" | "USD";

export const CURRENCIES: { code: CurrencyCode; label: string; symbol: string }[] = [
  { code: "LAK", label: "ກີບ", symbol: "₭" },
  { code: "THB", label: "ບາດ", symbol: "฿" },
  { code: "USD", label: "ໂດລາ", symbol: "$" },
];

const nf = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });
const nfQty = new Intl.NumberFormat("en-US", { maximumFractionDigits: 4 });

/** ຟໍແມັດຈຳນວນເງິນ ເຊັ່ນ 1,250,000 */
export function formatMoney(value: number | string): string {
  return nf.format(Number(value));
}

/** ຟໍແມັດຈຳນວນເງິນພ້ອມສະກຸນ ເຊັ່ນ 1,250,000 ₭ */
export function formatMoneyWithSymbol(
  value: number | string,
  currency: CurrencyCode = "LAK"
): string {
  const c = CURRENCIES.find((x) => x.code === currency);
  return `${nf.format(Number(value))} ${c?.symbol ?? currency}`;
}

/** ຟໍແມັດຈຳນວນ (ສະຕັອກ) — ຕັດ .0000 ອອກ */
export function formatQty(value: number | string): string {
  return nfQty.format(Number(value));
}

/** ແປງເງິນຕ່າງປະເທດ → LAK ຕາມເຣດ (1 ຕ່າງປະເທດ = rate LAK) */
export function toLak(amountForeign: number, rate: number): number {
  return Math.round(amountForeign * rate * 100) / 100;
}
