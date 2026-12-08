import { notFound } from "next/navigation";
import { prisma } from "@/core/db/prisma";
import { serialize } from "@/core/db/serialize";
import { getExchangeRates, getSettings } from "@/core/settings";
import { DOC_CONFIG, isDocType, type DocType } from "@/modules/sales/lib/print";
import { SaleDocument } from "@/modules/sales/components/print/sale-document";
import { Receipt80 } from "@/modules/sales/components/print/receipt-80";
import { PrintToolbar } from "@/modules/sales/components/print/print-toolbar";
import { t } from "@/core/i18n/lo";

export const metadata = { title: `${t.print} — ${t.appName}` };

// ຢູ່ນອກ group (app) — ບໍ່ມີ sidebar/header ເໝາະສຳລັບພິມ
export default async function SalePrintPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{
    type?: string;
    compact?: string;
    cur?: string;
    branch?: string;
    fs?: string;
  }>;
}) {
  const { id } = await params;
  const { type, compact, cur, branch, fs } = await searchParams;
  const docType: DocType = isDocType(type) ? type : "invoice";
  // ປຸ່ມ "ຫຍໍ້ໃຫ້ພໍໜ້າດຽວ": 1=ບັງຄັບຫຍໍ້, 0=ບັງຄັບປົກກະຕິ, ບໍ່ມີ=ອັດຕະໂນມັດ
  const compactOverride =
    compact === "1" ? true : compact === "0" ? false : undefined;
  const currency = cur === "THB" || cur === "USD" ? cur : "LAK";
  const branchSel = branch === "2" ? "2" : "1";
  const FONT_SIZES = ["xs", "sm", "md", "lg", "xl"] as const;
  const fontSize = (FONT_SIZES as readonly string[]).includes(fs ?? "")
    ? (fs as (typeof FONT_SIZES)[number])
    : undefined;

  const [sale, settings, rates] = await Promise.all([
    prisma.sale.findUnique({
      where: { id },
      include: {
        customer: { select: { name: true, phone: true, address: true } },
        user: { select: { name: true } },
        items: {
          include: {
            product: { select: { name: true, size: true, weightPerUnit: true } },
          },
        },
      },
    }),
    getSettings(),
    getExchangeRates(),
  ]);
  if (!sale) notFound();

  return (
    <div className="min-h-screen bg-muted print:bg-white">
      <PrintToolbar
        basePath={`/sales/${id}/print`}
        active={docType}
        autoCompact={sale.items.length > 12}
        showCurrency
        hasBranch2={!!settings.doc_addr2}
        showFontSize
        defaultFontSize={settings.doc_font_size}
        saveKind="SALE"
        saveId={id}
      />
      <div className="py-6 print:py-0">
        {docType === "receipt" ? (
          <div id="print-capture" className="mx-auto w-fit shadow print:shadow-none">
            <Receipt80 sale={serialize(sale)} settings={settings} />
          </div>
        ) : (
          <div id="print-capture" className="mx-auto max-w-[210mm] shadow print:shadow-none">
            <SaleDocument
              sale={serialize(sale)}
              settings={settings}
              rates={rates}
              config={DOC_CONFIG[docType]}
              compact={compactOverride}
              currency={currency}
              branch={branchSel}
              fontSize={fontSize}
            />
          </div>
        )}
      </div>
    </div>
  );
}
