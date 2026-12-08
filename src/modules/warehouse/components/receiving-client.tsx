"use client";

import { useState, useTransition } from "react";
import { format } from "date-fns";
import { PackageCheck } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatQty } from "@/core/currency";
import { useT } from "@/core/i18n/client";
import { receivePurchase } from "@/modules/purchasing/actions/purchases";

type Po = {
  id: string;
  code: string;
  status: "ORDERED" | "PARTIAL";
  expectedAt: string | null;
  createdAt: string;
  supplierInvoiceNo: string | null;
  /** ກາຍກຳນົດຮັບ (ຄິດຝັ່ງ server) */
  overdue: boolean;
  supplier: { name: string };
  items: { id: string; unitName: string; qty: string; qtyReceived: string; product: { name: string } }[];
};

const left = (it: Po["items"][number]) => Math.max(Number(it.qty) - Number(it.qtyReceived), 0);

function PoCard({ po }: { po: Po }) {
  const t = useT();
  const open = po.items.filter((it) => left(it) > 1e-9);
  const [qty, setQty] = useState<Record<string, string>>(() => Object.fromEntries(open.map((it) => [it.id, String(left(it))])));
  const [invoiceNo, setInvoiceNo] = useState(po.supplierInvoiceNo ?? "");
  const [pending, startTransition] = useTransition();

  return (
    <form
      className="space-y-3 rounded-xl border bg-card p-4"
      onSubmit={(e) => {
        e.preventDefault();
        startTransition(async () => {
          const res = await receivePurchase({
            purchaseId: po.id,
            lines: open.map((it) => ({ itemId: it.id, qty: qty[it.id] || 0 })),
            supplierInvoiceNo: invoiceNo || undefined,
          });
          if (res.ok) toast.success(`${t.purchase.received} — ${po.code}`);
          else toast.error(res.error);
        });
      }}
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-mono text-sm font-semibold">{po.code}</span>
        <span>{po.supplier.name}</span>
        <Badge variant={po.status === "PARTIAL" ? "warning" : "secondary"}>
          {po.status === "PARTIAL" ? t.purchase.partial : t.purchase.ordered}
        </Badge>
        {po.expectedAt && (
          <span className="text-xs text-muted-foreground">
            {t.purchase.expectedAt}: {format(new Date(po.expectedAt), "dd/MM/yyyy")}
          </span>
        )}
        {po.overdue && <Badge variant="destructive">{t.purchase.overdue}</Badge>}
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-muted-foreground">
              <th className="py-1 font-normal">{t.doc.product}</th>
              <th className="py-1 text-right font-normal">{t.purchase.qty}</th>
              <th className="py-1 text-right font-normal">{t.purchase.qtyReceived}</th>
              <th className="py-1 font-normal">{t.purchase.receiveQty}</th>
            </tr>
          </thead>
          <tbody>
            {open.map((it) => (
              <tr key={it.id} className="border-t">
                <td className="py-1">{it.product.name}</td>
                <td className="py-1 text-right whitespace-nowrap">
                  {formatQty(it.qty)} {it.unitName}
                </td>
                <td className="py-1 text-right">{formatQty(it.qtyReceived)}</td>
                <td className="py-1">
                  <Input
                    className="h-10 w-28"
                    inputMode="decimal"
                    aria-label={`${it.product.name} — ${t.purchase.receiveQty}`}
                    value={qty[it.id] ?? ""}
                    onChange={(e) => setQty({ ...qty, [it.id]: e.target.value.replace(/[^\d.]/g, "") })}
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex flex-wrap items-end gap-3">
        <div className="space-y-1.5">
          <Label htmlFor={`inv-${po.id}`}>{t.purchase.invoiceNo}</Label>
          <Input id={`inv-${po.id}`} className="h-10 w-56" value={invoiceNo} onChange={(e) => setInvoiceNo(e.target.value)} />
        </div>
        <Button type="submit" disabled={pending}>
          <PackageCheck className="size-4" />
          {t.purchase.receive}
        </Button>
      </div>
    </form>
  );
}

/** ຮັບເຄື່ອງເຂົ້າຕາມ PO ທີ່ອະນຸມັດແລ້ວ (ຮັບເປັນງວດໄດ້) */
export function ReceivingClient({ purchases }: { purchases: Po[] }) {
  const t = useT();
  if (purchases.length === 0) {
    return <p className="rounded-lg border border-dashed p-8 text-center text-muted-foreground">{t.purchase.nothingToReceive}</p>;
  }
  return (
    <div className="space-y-4">
      {purchases.map((po) => (
        <PoCard key={po.id} po={po} />
      ))}
    </div>
  );
}
