import { format } from "date-fns";
import type { DocConfig } from "@/lib/print";
import type { ShopSettings } from "@/lib/settings";
import { formatMoney, formatQty } from "@/lib/currency";
import { t } from "@/lib/i18n/lo";

export type PrintSale = {
  code: string;
  paymentStatus: "PAID" | "PARTIAL" | "UNPAID";
  subtotal: string;
  discount: string;
  total: string;
  paidAmount: string;
  customerName: string | null;
  shipAddress: string | null;
  shipPhone: string | null;
  transport: string | null;
  vehicleNo: string | null;
  deliveryDate: string | null;
  note: string | null;
  createdAt: string;
  customer: { name: string; phone: string | null; address: string | null } | null;
  user: { name: string };
  items: {
    id: string;
    unitName: string;
    qty: string;
    qtyBase: string;
    unitPrice: string;
    total: string;
    product: { name: string; weightPerUnit: string | null };
  }[];
};

function SignBox({ label, lines = 1 }: { label: string; lines?: number }) {
  return (
    <div className="text-center">
      <div className="font-medium underline">{label}</div>
      <div className="mt-1 space-y-4 text-left">
        {Array.from({ length: lines }).map((_, i) => (
          <div key={i}>{lines > 1 ? `${i + 1}` : ""}...........................</div>
        ))}
      </div>
    </div>
  );
}

/** ເອກະສານຂາຍສຳລັບພິມ — ບິນຂາຍ / ໃບສົ່ງເຄື່ອງ / ໃບສະເໜີລາຄາ ໃຊ້ layout ດຽວກັນ */
export function SaleDocument({
  sale,
  settings,
  rates,
  config,
}: {
  sale: PrintSale;
  settings: ShopSettings;
  rates: { THB: number; USD: number };
  config: DocConfig;
}) {
  // ນ້ຳໜັກ: weightPerUnit ເປັນ ກກ./ຫົວໜ່ວຍຖານ → ຄິດຕໍ່ຫົວໜ່ວຍທີ່ຂາຍ + ລວມ
  const rows = sale.items.map((item) => {
    const w = item.product.weightPerUnit
      ? Number(item.product.weightPerUnit)
      : null;
    const qty = Number(item.qty);
    const qtyBase = Number(item.qtyBase);
    const weightPerSoldUnit = w !== null && qty > 0 ? (w * qtyBase) / qty : null;
    const weightTotal = w !== null ? w * qtyBase : null;
    return { item, weightPerSoldUnit, weightTotal };
  });
  const totalWeight = rows.reduce((sum, r) => sum + (r.weightTotal ?? 0), 0);
  const total = Number(sale.total);
  const paid = Number(sale.paidAmount);
  const outstanding = total - paid;
  const minRows = 10; // ໃຫ້ຕາຕະລາງສູງຄົງທີ່ຄືແບບຟອມ

  return (
    <div className="mx-auto max-w-[210mm] bg-white p-8 text-sm text-black print:p-0">
      {/* ຫົວເອກະສານ */}
      <div className="text-center">
        <div className="text-xl font-bold">{settings.shop_name || t.appName}</div>
        {settings.shop_address && <div>{settings.shop_address}</div>}
        {settings.shop_phone && (
          <div>
            {t.doc.phone}: {settings.shop_phone}
          </div>
        )}
        <div className="mt-2 inline-block border-b-2 border-black px-6 text-lg font-bold">
          {config.title}
        </div>
      </div>

      {/* ຂໍ້ມູນລູກຄ້າ / ເອກະສານ */}
      <div className="mt-4 grid grid-cols-2 gap-x-8 gap-y-1">
        <div>
          {t.doc.buyer}:{" "}
          <b>{sale.customer?.name ?? sale.customerName ?? t.customer.walkIn}</b>
        </div>
        <div>
          {t.date}: {format(new Date(sale.createdAt), "dd/MM/yyyy")}
        </div>
        <div>
          {t.doc.address}:{" "}
          {sale.shipAddress ?? sale.customer?.address ?? "................................"}
        </div>
        <div>
          {t.doc.docNo}: <b>{sale.code}</b>
        </div>
        <div>
          {t.doc.phone}:{" "}
          {sale.shipPhone ?? sale.customer?.phone ?? "................................"}
        </div>
        <div>
          {t.doc.seller}: {sale.user.name}
        </div>
        <div>
          {t.doc.transport}: {sale.transport ?? "................................"}
        </div>
        <div>
          {t.doc.time}: {format(new Date(sale.createdAt), "HH:mm")}
        </div>
        <div>
          {t.doc.vehicle}: {sale.vehicleNo ?? "................................"}
        </div>
        <div>
          {t.sale.deliveryDate}:{" "}
          {sale.deliveryDate
            ? format(new Date(sale.deliveryDate), "dd/MM/yyyy")
            : "................................"}
        </div>
      </div>

      {/* ຕາຕະລາງສິນຄ້າ */}
      <table className="mt-3 w-full border-collapse border border-black [&_td]:border [&_td]:border-black [&_td]:px-1.5 [&_td]:py-1 [&_th]:border [&_th]:border-black [&_th]:px-1.5 [&_th]:py-1">
        <thead>
          <tr className="text-center">
            <th className="w-10">{t.doc.no}</th>
            <th>{t.doc.product}</th>
            <th className="w-20">{t.doc.unit}</th>
            <th className="w-20">{t.doc.qty}</th>
            <th className="w-24">{t.doc.weightPerUnit}</th>
            <th className="w-24">{t.doc.weightTotal}</th>
            {config.showPrices && (
              <>
                <th className="w-24">{t.doc.unitPrice}</th>
                <th className="w-28">{t.doc.amount}</th>
              </>
            )}
          </tr>
        </thead>
        <tbody>
          {rows.map(({ item, weightPerSoldUnit, weightTotal }, i) => (
            <tr key={item.id}>
              <td className="text-center">{i + 1}</td>
              <td>{item.product.name}</td>
              <td className="text-center">{item.unitName}</td>
              <td className="text-right">{formatQty(item.qty)}</td>
              <td className="text-right">
                {weightPerSoldUnit !== null ? formatQty(weightPerSoldUnit) : ""}
              </td>
              <td className="text-right">
                {weightTotal !== null ? formatQty(weightTotal) : ""}
              </td>
              {config.showPrices && (
                <>
                  <td className="text-right">{formatMoney(item.unitPrice)}</td>
                  <td className="text-right">{formatMoney(item.total)}</td>
                </>
              )}
            </tr>
          ))}
          {Array.from({ length: Math.max(minRows - rows.length, 0) }).map((_, i) => (
            <tr key={`empty-${i}`}>
              <td className="text-center">{rows.length + i + 1}</td>
              <td>&nbsp;</td>
              <td />
              <td />
              <td />
              <td />
              {config.showPrices && (
                <>
                  <td />
                  <td />
                </>
              )}
            </tr>
          ))}
          <tr className="font-bold">
            <td colSpan={5} className="text-center">
              {t.doc.grandTotal}
            </td>
            <td className="text-right">
              {totalWeight > 0 ? formatQty(totalWeight) : "-"}
            </td>
            {config.showPrices && (
              <>
                <td />
                <td className="text-right">{formatMoney(sale.subtotal)}</td>
              </>
            )}
          </tr>
        </tbody>
      </table>

      {/* ສ່ວນທ້າຍ: ຍອດເງິນ + ບັນຊີ */}
      <div className="mt-3 grid grid-cols-2 gap-x-8">
        <div className="space-y-1">
          {config.showBank && (
            <>
              <div>
                <b>{t.doc.paymentTerms}:</b>{" "}
                {sale.paymentStatus === "PAID" ? t.doc.termCash : t.doc.termCredit}
              </div>
              {settings.bank_info && (
                <div>
                  <b>{t.doc.bankAccounts}:</b>
                  <div className="whitespace-pre-line">{settings.bank_info}</div>
                </div>
              )}
            </>
          )}
        </div>
        {config.showPrices && (
          <div className="space-y-0.5">
            <div className="flex justify-between">
              <span>{t.doc.discount}</span>
              <span>{formatMoney(sale.discount)} ₭</span>
            </div>
            <div className="flex justify-between border-b border-black font-bold">
              <span>{t.doc.netTotal} (ກີບ)</span>
              <span>{formatMoney(total)} ₭</span>
            </div>
            {rates.THB > 0 && (
              <div className="flex justify-between">
                <span>{t.doc.netTotal} (ບາດ)</span>
                <span>{formatMoney(total / rates.THB)} ฿</span>
              </div>
            )}
            {rates.USD > 0 && (
              <div className="flex justify-between">
                <span>{t.doc.netTotal} (ໂດລາ)</span>
                <span>{formatMoney(total / rates.USD)} $</span>
              </div>
            )}
            {outstanding > 0 && (
              <>
                <div className="flex justify-between">
                  <span>{t.doc.paid}</span>
                  <span>{formatMoney(paid)} ₭</span>
                </div>
                <div className="flex justify-between font-bold">
                  <span>{t.doc.outstanding}</span>
                  <span>{formatMoney(outstanding)} ₭</span>
                </div>
              </>
            )}
          </div>
        )}
      </div>

      {/* ໝາຍເຫດ */}
      {settings.doc_remark && (
        <div className="mt-3 whitespace-pre-line border border-black p-2 text-xs">
          {t.note}: {settings.doc_remark}
        </div>
      )}
      {sale.note && (
        <div className="mt-2 text-xs">
          {t.note}: {sale.note}
        </div>
      )}

      {/* ຊ່ອງເຊັນ */}
      <div
        className={`mt-6 grid gap-4 text-xs ${config.showPaySignatures ? "grid-cols-5" : "grid-cols-3"}`}
      >
        {config.showPaySignatures && (
          <>
            <SignBox label={t.doc.signPayer} />
            <SignBox label={t.doc.signCashier} />
          </>
        )}
        <SignBox label={t.doc.signDeliverer} lines={3} />
        <SignBox label={t.doc.signReceiver} />
        <div className="text-center">
          <div className="font-medium underline">{t.doc.signApprover}</div>
          <div className="mt-1 space-y-4 text-left">
            <div>{t.doc.signWarehouse}..................</div>
            <div>{t.doc.signChecker}..................</div>
          </div>
        </div>
      </div>
    </div>
  );
}
