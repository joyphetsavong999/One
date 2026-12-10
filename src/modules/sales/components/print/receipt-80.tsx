import { format } from "date-fns";
import type { PrintSale } from "@/modules/sales/components/print/sale-document";
import type { ShopSettings } from "@/core/settings";
import { formatMoney, formatQty } from "@/core/currency";
import { t } from "@/core/i18n/lo";
import { ReceiptPayments } from "./payment-summary";

/** ໃບບິນຫຍໍ້ 80mm — ສຳລັບເຄື່ອງພິມໃບບິນຄວາມຮ້ອນ */
export function Receipt80({
  sale,
  settings,
}: {
  sale: PrintSale;
  settings: ShopSettings;
}) {
  const outstanding = Number(sale.total) - Number(sale.paidAmount);

  return (
    <div className="mx-auto w-[80mm] bg-white p-2 text-xs text-black [font-family:var(--font-phetsarath),monospace]">
      {/* ຕັ້ງເຈ້ຍ 80mm ສະເພາະໜ້ານີ້ (ທັບ A4 ໃນ globals) */}
      <style>{`@page { size: 80mm auto; margin: 3mm; }`}</style>

      <div className="text-center">
        <div className="text-sm font-bold">{settings.shop_name || t.appName}</div>
        {settings.shop_phone && <div>{t.doc.phone}: {settings.shop_phone}</div>}
      </div>

      <div className="my-1 border-t border-dashed border-black" />
      <div>
        {t.doc.docNo}: {sale.code}
      </div>
      <div>
        {t.date}: {format(new Date(sale.createdAt), "dd/MM/yyyy HH:mm")}
      </div>
      <div>
        {t.sale.customer}:{" "}
        {sale.customer?.name ?? sale.customerName ?? t.customer.walkIn}
      </div>
      <div>
        {t.sale.seller}: {sale.user.name}
      </div>
      <div className="my-1 border-t border-dashed border-black" />

      {sale.items.map((it) => (
        <div key={it.id} className="mb-1">
          <div>{it.product.name}</div>
          <div className="flex justify-between">
            <span>
              {formatQty(it.qty)} {it.unitName} × {formatMoney(it.unitPrice)}
            </span>
            <span>{formatMoney(it.total)}</span>
          </div>
        </div>
      ))}

      <div className="my-1 border-t border-dashed border-black" />
      <div className="flex justify-between">
        <span>{t.sale.subtotal}</span>
        <span>{formatMoney(sale.subtotal)}</span>
      </div>
      {Number(sale.discount) > 0 && (
        <div className="flex justify-between">
          <span>{t.sale.discount}</span>
          <span>−{formatMoney(sale.discount)}</span>
        </div>
      )}
      <div className="flex justify-between text-sm font-bold">
        <span>{t.sale.grandTotal}</span>
        <span>{formatMoney(sale.total)} ₭</span>
      </div>
      <ReceiptPayments sale={sale} />
      {outstanding > 0 && (
        <>
          <div className="flex justify-between">
            <span>{t.doc.paid}</span>
            <span>{formatMoney(sale.paidAmount)}</span>
          </div>
          <div className="flex justify-between font-bold">
            <span>{t.doc.outstanding}</span>
            <span>{formatMoney(outstanding)}</span>
          </div>
        </>
      )}

      <div className="my-1 border-t border-dashed border-black" />
      <div className="text-center">ຂອບໃຈທີ່ອຸດໜູນ 🙏</div>
    </div>
  );
}
