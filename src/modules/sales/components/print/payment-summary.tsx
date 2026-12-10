import { format } from "date-fns";
import { receiptSummary, type ReceiptLine, type ReceiptPaymentInput } from "@one/domain/sales/receipt";
import { CURRENCIES, formatMoney } from "@/core/currency";
import { t } from "@/core/i18n/lo";

// ສ່ວນ "ການຈ່າຍເງິນ" ຂອງໃບບິນ: ຊຳລະດ້ວຍຫຍັງ, ຮັບມາເທົ່າໃດ, ທອນເທົ່າໃດ

export type PrintPayments = {
  createdAt: string;
  total: string;
  paidAmount: string;
  changeLak?: string | null;
  payments?: (Omit<ReceiptPaymentInput, "paidAt"> & { paidAt: string })[];
};

const sym = (c: string) => CURRENCIES.find((x) => x.code === c)?.symbol ?? c;
const methodLabel = (m: ReceiptLine["method"]) => (m === "CASH" ? t.sale.cash : m === "TRANSFER" ? t.sale.transfer : t.ret.reasons.OTHER);

/** ຂໍ້ຄວາມສັ້ນຂອງ 1 ຊ່ອງທາງ ເຊັ່ນ "ເງິນສົດ 5 $ (×21,800)" */
function lineLabel(l: ReceiptLine) {
  const foreign = l.foreign != null && l.currency !== "LAK" ? ` ${formatMoney(l.foreign)} ${sym(l.currency)}${l.rate ? ` (×${formatMoney(l.rate)})` : ""}` : "";
  return `${methodLabel(l.method)}${foreign}`;
}

export function hasPayments(sale: PrintPayments) {
  return (sale.payments?.length ?? 0) > 0;
}

/** ໃບບິນ 80mm: ແຖວຕໍ່ຊ່ອງທາງ + ຮັບມາ + ທອນ */
export function ReceiptPayments({ sale }: { sale: PrintPayments }) {
  if (!hasPayments(sale)) return null;
  const s = receiptSummary({ ...sale, payments: sale.payments! });
  return (
    <>
      {s.atSale.map((l, i) => (
        <div key={i} className="flex justify-between gap-2">
          <span>{lineLabel(l)}</span>
          <span>{formatMoney(l.lak)}</span>
        </div>
      ))}
      {s.atSale.length > 0 && (
        <div className="flex justify-between">
          <span>{t.doc.received}</span>
          <span>{formatMoney(s.received)}</span>
        </div>
      )}
      {s.change > 0 && (
        <div className="flex justify-between font-bold">
          <span>{t.doc.change}</span>
          <span>{formatMoney(s.change)}</span>
        </div>
      )}
      {s.later.map((l, i) => (
        <div key={`l${i}`} className="flex justify-between gap-2">
          <span>
            {t.doc.paidOn.replace("{d}", format(l.paidAt, "dd/MM"))} · {lineLabel(l)}
          </span>
          <span>{formatMoney(l.lak)}</span>
        </div>
      ))}
    </>
  );
}

/** ບິນ A4: ແຖວດຽວ "ຊຳລະດ້ວຍ: ເງິນສົດ 1,000,000 + ເງິນໂອນ 200,000 · ຮັບມາ … · ທອນ …" */
export function A4Payments({ sale }: { sale: PrintPayments }) {
  if (!hasPayments(sale)) return null;
  const s = receiptSummary({ ...sale, payments: sale.payments! });
  const parts = [...s.atSale, ...s.later].map(
    (l) => `${l.later ? `${format(l.paidAt, "dd/MM")} ` : ""}${lineLabel(l)} ${formatMoney(l.lak)}`
  );
  return (
    <div>
      <b>{t.doc.paidWith}:</b> {parts.join(" + ")}
      {s.change > 0 && (
        <>
          {" · "}
          {t.doc.received} {formatMoney(s.received)} · {t.doc.change} {formatMoney(s.change)}
        </>
      )}
    </div>
  );
}
