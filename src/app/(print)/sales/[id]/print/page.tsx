import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { serialize } from "@/lib/serialize";
import { getExchangeRates, getSettings } from "@/lib/settings";
import { DOC_CONFIG, isDocType, type DocType } from "@/lib/print";
import { SaleDocument } from "@/components/print/sale-document";
import { Receipt80 } from "@/components/print/receipt-80";
import { PrintToolbar } from "@/components/print/print-toolbar";
import { t } from "@/lib/i18n/lo";

export const metadata = { title: `${t.print} — ${t.appName}` };

// ຢູ່ນອກ group (app) — ບໍ່ມີ sidebar/header ເໝາະສຳລັບພິມ
export default async function SalePrintPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ type?: string }>;
}) {
  const { id } = await params;
  const { type } = await searchParams;
  const docType: DocType = isDocType(type) ? type : "invoice";

  const [sale, settings, rates] = await Promise.all([
    prisma.sale.findUnique({
      where: { id },
      include: {
        customer: { select: { name: true, phone: true, address: true } },
        user: { select: { name: true } },
        items: {
          include: {
            product: { select: { name: true, weightPerUnit: true } },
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
      <PrintToolbar basePath={`/sales/${id}/print`} active={docType} />
      <div className="py-6 print:py-0">
        {docType === "receipt" ? (
          <div className="mx-auto w-fit shadow print:shadow-none">
            <Receipt80 sale={serialize(sale)} settings={settings} />
          </div>
        ) : (
          <div className="mx-auto max-w-[210mm] shadow print:shadow-none">
            <SaleDocument
              sale={serialize(sale)}
              settings={settings}
              rates={rates}
              config={DOC_CONFIG[docType]}
            />
          </div>
        )}
      </div>
    </div>
  );
}
