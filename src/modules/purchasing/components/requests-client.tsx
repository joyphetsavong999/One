"use client";

import { useState, useTransition } from "react";
import { format } from "date-fns";
import { Plus, ShoppingBag, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ProductPicker, type PickerProduct } from "@/components/shared/product-picker";
import { formatMoney, formatQty } from "@/core/currency";
import { useT } from "@/core/i18n/client";
import {
  createPurchaseFromRequest,
  createPurchaseRequest,
  rejectPurchaseRequest,
} from "@/modules/purchasing/actions/requests";

type RequestRow = {
  id: string;
  code: string;
  status: "OPEN" | "ORDERED" | "REJECTED";
  note: string | null;
  createdAt: string;
  requestedBy: { name: string };
  purchases: { code: string }[];
  items: { id: string; productId: string; qtyBase: string; note: string | null; product: { name: string; baseUnit: { name: string } } }[];
};

type Option = { id: string; name: string };
type LastPrice = Record<string, { supplierId: string; unitCost: number }>;

function StatusBadge({ status }: { status: RequestRow["status"] }) {
  const t = useT();
  return (
    <Badge variant={status === "OPEN" ? "warning" : status === "ORDERED" ? "success" : "outline"}>{t.pr[status]}</Badge>
  );
}

/** ຟອມສ້າງໃບຂໍຊື້ (ຈຳນວນເປັນຫົວໜ່ວຍຖານ) — ໃຊ້ຮ່ວມກັບໜ້າແນະນຳສັ່ງຊື້ */
export function NewRequestDialog({
  products,
  open,
  onOpenChange,
  initial,
}: {
  products: PickerProduct[];
  open: boolean;
  onOpenChange: (o: boolean) => void;
  initial?: { productId: string; qtyBase: string }[];
}) {
  const t = useT();
  const [lines, setLines] = useState<{ productId: string; qtyBase: string }[]>(initial ?? [{ productId: "", qtyBase: "" }]);
  const [note, setNote] = useState("");
  const [pending, startTransition] = useTransition();

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{t.pr.new}</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          {lines.map((l, i) => {
            const p = products.find((x) => x.id === l.productId);
            return (
              <div key={i} className="flex items-end gap-2">
                <div className="min-w-0 flex-1">
                  <ProductPicker
                    products={products}
                    value={l.productId}
                    onSelect={(prod) => setLines(lines.map((x, j) => (j === i ? { ...x, productId: prod.id } : x)))}
                  />
                </div>
                <div className="w-32 space-y-1">
                  <Label className="text-xs">
                    {t.pr.qtyBase}
                    {p ? ` (${p.baseUnit.name})` : ""}
                  </Label>
                  <Input
                    inputMode="decimal"
                    value={l.qtyBase}
                    onChange={(e) =>
                      setLines(lines.map((x, j) => (j === i ? { ...x, qtyBase: e.target.value.replace(/[^\d.]/g, "") } : x)))
                    }
                  />
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={t.delete}
                  onClick={() => setLines(lines.filter((_, j) => j !== i))}
                >
                  <Trash2 className="size-4" />
                </Button>
              </div>
            );
          })}
          <Button type="button" variant="outline" size="sm" onClick={() => setLines([...lines, { productId: "", qtyBase: "" }])}>
            <Plus className="size-4" />
            {t.purchase.addItem}
          </Button>
          <div className="space-y-1.5">
            <Label htmlFor="pr-note">{t.note}</Label>
            <Input id="pr-note" value={note} onChange={(e) => setNote(e.target.value)} />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => onOpenChange(false)}>
              {t.cancel}
            </Button>
            <Button
              disabled={pending}
              onClick={() =>
                startTransition(async () => {
                  const items = lines.filter((l) => l.productId && Number(l.qtyBase) > 0);
                  if (items.length === 0) return void toast.error(t.required);
                  const res = await createPurchaseRequest({ note, items });
                  if (res.ok) {
                    toast.success(`${t.pr.created} ${res.code ?? ""}`);
                    onOpenChange(false);
                  } else toast.error(res.error);
                })
              }
            >
              {t.save}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function ToPoDialog({
  request,
  suppliers,
  lastPrice,
  onClose,
}: {
  request: RequestRow;
  suppliers: Option[];
  lastPrice: LastPrice;
  onClose: () => void;
}) {
  const t = useT();
  const firstLast = request.items.map((i) => lastPrice[i.productId]).find(Boolean);
  const [supplierId, setSupplierId] = useState(firstLast?.supplierId ?? "");
  const [expectedAt, setExpectedAt] = useState("");
  const [cost, setCost] = useState<Record<string, string>>(() =>
    Object.fromEntries(request.items.map((i) => [i.id, lastPrice[i.productId] ? String(lastPrice[i.productId].unitCost) : ""]))
  );
  const [pending, startTransition] = useTransition();
  const total = request.items.reduce((s, i) => s + Number(i.qtyBase) * Number(cost[i.id] || 0), 0);

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>
            {t.pr.toPo} — {request.code}
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="po-supplier">{t.pr.supplier}</Label>
              <select
                id="po-supplier"
                className="h-10 w-full rounded-md border bg-background px-2 text-sm"
                value={supplierId}
                onChange={(e) => setSupplierId(e.target.value)}
              >
                <option value="" disabled>
                  —
                </option>
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="po-due">{t.purchase.expectedAt}</Label>
              <Input id="po-due" type="date" value={expectedAt} onChange={(e) => setExpectedAt(e.target.value)} />
            </div>
          </div>
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-muted-foreground">
                <th className="py-1 font-normal">{t.doc.product}</th>
                <th className="py-1 text-right font-normal">{t.pr.qtyBase}</th>
                <th className="py-1 font-normal">{t.purchase.unitCost}</th>
              </tr>
            </thead>
            <tbody>
              {request.items.map((i) => (
                <tr key={i.id} className="border-t">
                  <td className="py-1">{i.product.name}</td>
                  <td className="py-1 text-right whitespace-nowrap">
                    {formatQty(i.qtyBase)} {i.product.baseUnit.name}
                  </td>
                  <td className="py-1">
                    <Input
                      className="h-10 w-32"
                      inputMode="decimal"
                      aria-label={`${i.product.name} — ${t.purchase.unitCost}`}
                      value={cost[i.id] ?? ""}
                      onChange={(e) => setCost({ ...cost, [i.id]: e.target.value.replace(/[^\d.]/g, "") })}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="text-sm">
            {t.purchase.totalCost}: <span className="font-semibold">{formatMoney(total)} ₭</span>
          </p>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={onClose}>
              {t.cancel}
            </Button>
            <Button
              disabled={pending || !supplierId}
              onClick={() =>
                startTransition(async () => {
                  const res = await createPurchaseFromRequest({
                    requestId: request.id,
                    supplierId,
                    expectedAt: expectedAt || undefined,
                    items: request.items.map((i) => ({ productId: i.productId, qty: i.qtyBase, unitCost: cost[i.id] || 0 })),
                  });
                  if (res.ok) {
                    toast.success(`${t.purchase.submitForApproval}: ${res.code ?? ""}`);
                    onClose();
                  } else toast.error(res.error);
                })
              }
            >
              {t.purchase.submitForApproval}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function RequestsClient({
  requests,
  products,
  suppliers,
  lastPrice,
  canEdit,
  canOrder,
  canManage,
}: {
  requests: RequestRow[];
  products: PickerProduct[];
  suppliers: Option[];
  lastPrice: LastPrice;
  /** ສ້າງໃບຂໍຊື້ (ສາງ ຫຼື ຈັດຊື້ EDIT) */
  canEdit: boolean;
  /** ສ້າງ PO ຈາກໃບຂໍຊື້ (ຈັດຊື້ EDIT) */
  canOrder: boolean;
  /** ປະຕິເສດ (ຈັດຊື້ MANAGE) */
  canManage: boolean;
}) {
  const t = useT();
  const [creating, setCreating] = useState(false);
  const [ordering, setOrdering] = useState<RequestRow | null>(null);
  const [pending, startTransition] = useTransition();

  return (
    <div className="space-y-3">
      {canEdit && (
        <div className="flex justify-end">
          <Button size="sm" onClick={() => setCreating(true)}>
            <Plus className="size-4" />
            {t.pr.new}
          </Button>
        </div>
      )}
      <div className="overflow-x-auto rounded-lg border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t.sale.code}</TableHead>
              <TableHead>{t.date}</TableHead>
              <TableHead>{t.pr.requestedBy}</TableHead>
              <TableHead>{t.doc.product}</TableHead>
              <TableHead>{t.status}</TableHead>
              <TableHead className="w-24 text-right">{t.actions}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {requests.map((r) => (
              <TableRow key={r.id} className={r.status === "REJECTED" ? "opacity-50" : ""}>
                <TableCell className="font-mono text-xs">{r.code}</TableCell>
                <TableCell className="whitespace-nowrap">{format(new Date(r.createdAt), "dd/MM/yyyy")}</TableCell>
                <TableCell>{r.requestedBy.name}</TableCell>
                <TableCell className="text-sm">
                  {r.items.map((i) => `${i.product.name} × ${formatQty(i.qtyBase)} ${i.product.baseUnit.name}`).join(", ")}
                  {r.note && <div className="text-xs text-muted-foreground">{r.note}</div>}
                </TableCell>
                <TableCell>
                  <StatusBadge status={r.status} />
                  {r.purchases.map((p) => (
                    <span key={p.code} className="ml-1 font-mono text-xs text-muted-foreground">
                      {p.code}
                    </span>
                  ))}
                </TableCell>
                <TableCell className="whitespace-nowrap text-right">
                  {r.status === "OPEN" && canOrder && (
                    <Button variant="ghost" size="icon-sm" aria-label={t.pr.toPo} title={t.pr.toPo} onClick={() => setOrdering(r)}>
                      <ShoppingBag className="size-4 text-primary" />
                    </Button>
                  )}
                  {r.status === "OPEN" && canManage && (
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={t.pr.reject}
                      title={t.pr.reject}
                      disabled={pending}
                      onClick={() =>
                        startTransition(async () => {
                          const res = await rejectPurchaseRequest(r.id);
                          if (res.ok) toast.success(t.saveSuccess);
                          else toast.error(res.error);
                        })
                      }
                    >
                      <X className="size-4 text-destructive" />
                    </Button>
                  )}
                </TableCell>
              </TableRow>
            ))}
            {requests.length === 0 && (
              <TableRow>
                <TableCell colSpan={6} className="py-8 text-center text-muted-foreground">
                  {t.pr.empty}
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
      {creating && <NewRequestDialog products={products} open={creating} onOpenChange={setCreating} />}
      {ordering && (
        <ToPoDialog request={ordering} suppliers={suppliers} lastPrice={lastPrice} onClose={() => setOrdering(null)} />
      )}
    </div>
  );
}
