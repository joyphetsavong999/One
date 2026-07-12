"use client";

import { useMemo, useState, useTransition } from "react";
import { format } from "date-fns";
import { Eye, PackageCheck, Plus, Search, X } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { ProductPicker, type PickerProduct } from "@/components/product-picker";
import {
  createPurchase,
  receivePurchase,
  cancelPurchase,
  type PurchaseInput,
} from "@/actions/purchases";
import { formatMoney, formatQty } from "@/lib/currency";
import { t } from "@/lib/i18n/lo";

type Option = { id: string; name: string };

type PurchaseRow = {
  id: string;
  code: string;
  status: "DRAFT" | "RECEIVED" | "CANCELLED";
  totalCost: string;
  note: string | null;
  receivedAt: string | null;
  createdAt: string;
  supplier: { name: string };
  user: { name: string };
  items: {
    id: string;
    unitName: string;
    qty: string;
    qtyBase: string;
    unitCost: string;
    totalCost: string;
    product: { name: string };
  }[];
};

type ItemForm = {
  productId: string;
  productName: string;
  unitId: string;
  unitOptions: { unitId: string; name: string }[];
  qty: string;
  unitCost: string;
};

const STATUS_LABEL: Record<PurchaseRow["status"], string> = {
  DRAFT: t.purchase.draft,
  RECEIVED: t.purchase.received,
  CANCELLED: t.purchase.cancelled,
};

function StatusBadge({ status }: { status: PurchaseRow["status"] }) {
  const variant =
    status === "RECEIVED"
      ? "default"
      : status === "DRAFT"
        ? "secondary"
        : "outline";
  return <Badge variant={variant}>{STATUS_LABEL[status]}</Badge>;
}

export function PurchasesClient({
  purchases,
  suppliers,
  products,
  canManage,
}: {
  purchases: PurchaseRow[];
  suppliers: Option[];
  products: PickerProduct[];
  canManage: boolean;
}) {
  const [query, setQuery] = useState("");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [viewing, setViewing] = useState<PurchaseRow | null>(null);
  const [confirming, setConfirming] = useState<{
    purchase: PurchaseRow;
    action: "receive" | "cancel";
  } | null>(null);
  const [pending, startTransition] = useTransition();

  const [supplierId, setSupplierId] = useState("");
  const [note, setNote] = useState("");
  const [items, setItems] = useState<ItemForm[]>([]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return purchases;
    return purchases.filter(
      (p) =>
        p.code.toLowerCase().includes(q) ||
        p.supplier.name.toLowerCase().includes(q)
    );
  }, [purchases, query]);

  const formTotal = items.reduce(
    (sum, i) => sum + Number(i.qty || 0) * Number(i.unitCost || 0),
    0
  );

  function openNew() {
    setSupplierId(suppliers[0]?.id ?? "");
    setNote("");
    setItems([]);
    setDialogOpen(true);
  }

  function setItem(i: number, patch: Partial<ItemForm>) {
    setItems((list) => list.map((it, j) => (j === i ? { ...it, ...patch } : it)));
  }

  function selectProduct(i: number, p: PickerProduct) {
    setItem(i, {
      productId: p.id,
      productName: p.name,
      unitId: p.baseUnitId,
      unitOptions: [
        { unitId: p.baseUnitId, name: p.baseUnit.name },
        ...p.units.map((u) => ({ unitId: u.unitId, name: u.unit.name })),
      ],
      unitCost: p.costPrice,
    });
  }

  function submit(receive: boolean) {
    if (!supplierId) return toast.error(t.required);
    if (items.length === 0 || items.some((i) => !i.productId || !i.qty)) {
      return toast.error(t.required);
    }
    const payload: PurchaseInput = {
      supplierId,
      note: note || undefined,
      receive,
      items: items.map((i) => ({
        productId: i.productId,
        unitId: i.unitId,
        qty: i.qty,
        unitCost: i.unitCost || 0,
      })),
    };
    startTransition(async () => {
      const res = await createPurchase(payload);
      if (res.ok) {
        toast.success(t.saveSuccess);
        setDialogOpen(false);
      } else toast.error(res.error);
    });
  }

  function runConfirmed() {
    if (!confirming) return;
    const { purchase, action } = confirming;
    startTransition(async () => {
      const res =
        action === "receive"
          ? await receivePurchase(purchase.id)
          : await cancelPurchase(purchase.id);
      if (res.ok) toast.success(t.saveSuccess);
      else toast.error(res.error);
      setConfirming(null);
    });
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <div className="relative max-w-sm flex-1">
          <Search className="absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            className="pl-8"
            placeholder={t.search}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        {canManage && (
          <Button size="sm" className="ml-auto" onClick={openNew}>
            <Plus className="size-4" />
            {t.add}
          </Button>
        )}
      </div>

      <div className="overflow-x-auto rounded-lg border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t.purchase.code}</TableHead>
              <TableHead>{t.date}</TableHead>
              <TableHead>{t.purchase.supplier}</TableHead>
              <TableHead className="text-right">{t.purchase.totalCost}</TableHead>
              <TableHead>{t.status}</TableHead>
              <TableHead className="w-28 text-right">{t.actions}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.length === 0 && (
              <TableRow>
                <TableCell colSpan={6} className="text-center text-muted-foreground">
                  {t.noData}
                </TableCell>
              </TableRow>
            )}
            {filtered.map((p) => (
              <TableRow key={p.id}>
                <TableCell className="font-mono text-xs">{p.code}</TableCell>
                <TableCell className="whitespace-nowrap">
                  {format(new Date(p.createdAt), "dd/MM/yyyy HH:mm")}
                </TableCell>
                <TableCell>{p.supplier.name}</TableCell>
                <TableCell className="text-right">
                  {formatMoney(p.totalCost)}
                </TableCell>
                <TableCell>
                  <StatusBadge status={p.status} />
                </TableCell>
                <TableCell className="text-right">
                  <Button variant="ghost" size="icon-sm" onClick={() => setViewing(p)}>
                    <Eye className="size-4" />
                  </Button>
                  {canManage && p.status === "DRAFT" && (
                    <>
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        title={t.purchase.receive}
                        onClick={() => setConfirming({ purchase: p, action: "receive" })}
                      >
                        <PackageCheck className="size-4 text-green-600" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        title={t.cancel}
                        onClick={() => setConfirming({ purchase: p, action: "cancel" })}
                      >
                        <X className="size-4 text-destructive" />
                      </Button>
                    </>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      {/* ສ້າງໃບຮັບໃໝ່ */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {t.add} — {t.purchase.title}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label>{t.purchase.supplier}</Label>
              <Select value={supplierId} onValueChange={setSupplierId}>
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {suppliers.map((s) => (
                    <SelectItem key={s.id} value={s.id}>
                      {s.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2 rounded-lg border p-3">
              <div className="flex items-center justify-between">
                <Label>{t.purchase.addItem}</Label>
                <Button
                  type="button"
                  variant="outline"
                  size="xs"
                  onClick={() =>
                    setItems((list) => [
                      ...list,
                      {
                        productId: "",
                        productName: "",
                        unitId: "",
                        unitOptions: [],
                        qty: "",
                        unitCost: "",
                      },
                    ])
                  }
                >
                  <Plus className="size-3" />
                  {t.add}
                </Button>
              </div>
              {items.map((item, i) => (
                <div key={i} className="grid grid-cols-[1fr_auto] items-end gap-2 md:grid-cols-[2fr_6rem_5rem_7rem_auto]">
                  <div className="space-y-1 md:col-span-1">
                    {i === 0 && <Label className="text-xs">{t.product.title}</Label>}
                    <ProductPicker
                      products={products}
                      value={item.productId}
                      onSelect={(p) => selectProduct(i, p)}
                    />
                  </div>
                  <div className="space-y-1">
                    {i === 0 && <Label className="text-xs">{t.unit.title}</Label>}
                    <Select
                      value={item.unitId}
                      onValueChange={(v) => setItem(i, { unitId: v })}
                      disabled={!item.productId}
                    >
                      <SelectTrigger className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {item.unitOptions.map((u) => (
                          <SelectItem key={u.unitId} value={u.unitId}>
                            {u.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1">
                    {i === 0 && <Label className="text-xs">{t.purchase.qty}</Label>}
                    <Input
                      type="number"
                      min={0}
                      step="any"
                      value={item.qty}
                      onChange={(e) => setItem(i, { qty: e.target.value })}
                    />
                  </div>
                  <div className="space-y-1">
                    {i === 0 && (
                      <Label className="text-xs">{t.purchase.unitCost}</Label>
                    )}
                    <Input
                      type="number"
                      min={0}
                      step="any"
                      value={item.unitCost}
                      onChange={(e) => setItem(i, { unitCost: e.target.value })}
                    />
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    onClick={() =>
                      setItems((list) => list.filter((_, j) => j !== i))
                    }
                  >
                    <X className="size-4" />
                  </Button>
                </div>
              ))}
              {items.length > 0 && (
                <div className="pt-1 text-right text-sm font-medium">
                  {t.total}: {formatMoney(formTotal)} ₭
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              <Label>{t.note}</Label>
              <Textarea
                rows={2}
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
            </div>

            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setDialogOpen(false)}
              >
                {t.cancel}
              </Button>
              <Button
                type="button"
                variant="secondary"
                disabled={pending}
                onClick={() => submit(false)}
              >
                {t.save} ({t.purchase.draft})
              </Button>
              <Button type="button" disabled={pending} onClick={() => submit(true)}>
                <PackageCheck className="size-4" />
                {t.purchase.receive}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* ລາຍລະອຽດໃບຮັບ */}
      <Dialog open={!!viewing} onOpenChange={(o) => !o && setViewing(null)}>
        <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              {viewing?.code}
              {viewing && <StatusBadge status={viewing.status} />}
            </DialogTitle>
          </DialogHeader>
          {viewing && (
            <div className="space-y-3 text-sm">
              <div className="grid grid-cols-2 gap-2 text-muted-foreground">
                <div>
                  {t.purchase.supplier}: <span className="text-foreground">{viewing.supplier.name}</span>
                </div>
                <div>
                  {t.date}:{" "}
                  <span className="text-foreground">
                    {format(new Date(viewing.createdAt), "dd/MM/yyyy HH:mm")}
                  </span>
                </div>
              </div>
              <div className="overflow-x-auto rounded-lg border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{t.product.title}</TableHead>
                      <TableHead className="text-right">{t.purchase.qty}</TableHead>
                      <TableHead className="text-right">{t.purchase.unitCost}</TableHead>
                      <TableHead className="text-right">{t.total}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {viewing.items.map((it) => (
                      <TableRow key={it.id}>
                        <TableCell>{it.product.name}</TableCell>
                        <TableCell className="text-right">
                          {formatQty(it.qty)} {it.unitName}
                        </TableCell>
                        <TableCell className="text-right">
                          {formatMoney(it.unitCost)}
                        </TableCell>
                        <TableCell className="text-right">
                          {formatMoney(it.totalCost)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
              <div className="text-right font-medium">
                {t.total}: {formatMoney(viewing.totalCost)} ₭
              </div>
              {viewing.note && (
                <div className="text-muted-foreground">
                  {t.note}: {viewing.note}
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* ຢືນຢັນ ຮັບເຂົ້າ/ຍົກເລີກ */}
      <AlertDialog
        open={!!confirming}
        onOpenChange={(o) => !o && setConfirming(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {confirming?.action === "receive"
                ? `${t.purchase.receive} — ${confirming.purchase.code}?`
                : `${t.cancel} — ${confirming?.purchase.code}?`}
            </AlertDialogTitle>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t.cancel}</AlertDialogCancel>
            <AlertDialogAction disabled={pending} onClick={runConfirmed}>
              {t.confirm}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
