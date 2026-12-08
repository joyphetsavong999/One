import { notFound } from "next/navigation";
import { prisma } from "@/core/db/prisma";
import { getExchangeRates, getSettings } from "@/core/settings";
import { DOC_CONFIG } from "@/modules/sales/lib/print";
import { SaleDocument, type PrintSale } from "@/modules/sales/components/print/sale-document";
import { PrintToolbar } from "@/modules/sales/components/print/print-toolbar";
import { t } from "@/core/i18n/lo";

export const metadata = { title: `${t.print} — ${t.appName}` };

// ພິມໃບສະເໜີລາຄາ — ໃຊ້ template ດຽວກັບບິນຂາຍ (config "quote")
export default async function QuotePrintPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{
    compact?: string;
    cur?: string;
    branch?: string;
    fs?: string;
  }>;
}) {
  const { id } = await params;
  const { compact, cur, branch, fs } = await searchParams;
  const compactOverride =
    compact === "1" ? true : compact === "0" ? false : undefined;
  const currency = cur === "THB" || cur === "USD" ? cur : "LAK";
  const branchSel = branch === "2" ? "2" : "1";
  const FONT_SIZES = ["xs", "sm", "md", "lg", "xl"] as const;
  const fontSize = (FONT_SIZES as readonly string[]).includes(fs ?? "")
    ? (fs as (typeof FONT_SIZES)[number])
    : undefined;
  const [quote, settings, rates] = await Promise.all([
    prisma.quotation.findUnique({
      where: { id },
      include: {
        customer: { select: { name: true, phone: true, address: true } },
        user: { select: { name: true } },
        items: {
          include: {
            product: {
              select: {
                name: true,
                size: true,
                weightPerUnit: true,
                baseUnitId: true,
                units: { select: { unitId: true, factor: true } },
              },
            },
          },
        },
      },
    }),
    getSettings(),
    getExchangeRates(),
  ]);
  if (!quote) notFound();

  // ແປງເປັນຮູບແບບດຽວກັບບິນຂາຍ (qtyBase ຄິດຈາກ factor ປັດຈຸບັນ — ໃຊ້ສະແດງນ້ຳໜັກ)
  const printSale: PrintSale = {
    code: quote.code,
    paymentStatus: "PAID",
    subtotal: quote.subtotal.toString(),
    discount: quote.discount.toString(),
    total: quote.total.toString(),
    paidAmount: quote.total.toString(),
    customerName: quote.customerName,
    // ที่อยู่/เบอร์จัดส่งที่กรอกในใบเสนอ — ถ้าว่างใช้ที่อยู่/เบอร์ลูกค้า, ว่างอีก SaleDocument fallback ไปใช้ข้อมูลลูกค้าในระบบ
    shipAddress: quote.shipAddress ?? quote.customerAddress,
    shipPhone: quote.shipPhone ?? quote.customerPhone,
    transport: quote.transport,
    vehicleNo: null,
    deliveryDate: null,
    note: quote.note,
    createdAt: quote.createdAt.toISOString(),
    customer: quote.customer,
    user: quote.user,
    items: quote.items.map((it) => {
      const factor =
        it.unitId === it.product.baseUnitId
          ? 1
          : Number(
              it.product.units.find((u) => u.unitId === it.unitId)?.factor ?? 1
            );
      return {
        id: it.id,
        unitName: it.unitName,
        qty: it.qty.toString(),
        qtyBase: (Number(it.qty) * factor).toFixed(4),
        unitPrice: it.unitPrice.toString(),
        total: it.total.toString(),
        product: {
          name: it.product.name,
          size: it.product.size ?? null,
          weightPerUnit: it.product.weightPerUnit?.toString() ?? null,
        },
      };
    }),
  };

  return (
    <div className="min-h-screen bg-muted print:bg-white">
      <PrintToolbar
        basePath={`/quotes/${id}/print`}
        active="quote"
        types={["quote"]}
        autoCompact={quote.items.length > 12}
        showCurrency
        hasBranch2={!!settings.doc_addr2}
        showFontSize
        defaultFontSize={settings.doc_font_size}
        saveKind="QUOTE"
        saveId={id}
      />
      <div className="py-6 print:py-0">
        <div id="print-capture" className="mx-auto max-w-[210mm] shadow print:shadow-none">
          <SaleDocument
            sale={printSale}
            settings={settings}
            rates={rates}
            config={DOC_CONFIG.quote}
            compact={compactOverride}
            currency={currency}
            branch={branchSel}
            fontSize={fontSize}
          />
        </div>
      </div>
    </div>
  );
}
