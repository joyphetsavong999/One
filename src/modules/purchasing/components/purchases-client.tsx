"use client";

import { useMemo, useRef, useState, useTransition } from "react";
import { format } from "date-fns";
import { Eye, FileText, PackageCheck, Paperclip, Plus, Search, Trash2, X } from "lucide-react";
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
import { ProductPicker, type PickerProduct } from "@/components/shared/product-picker";
import {
  createPurchase,
  approvePurchase,
  cancelPurchase,
  addPurchaseAttachment,
  deletePurchaseAttachment,
} from "@/modules/purchasing/actions/purchases";
import type { PurchaseInput } from "@one/domain/purchasing/schemas";
import { compressImage } from "@/core/compress-image";
import { formatMoney, formatQty } from "@/core/currency";
import { useT } from "@/core/i18n/client";

type Option = { id: string; name: string };

type PurchaseRow = {
  id: string;
  code: string;
  status: "DRAFT" | "PENDING_APPROVAL" | "ORDERED" | "PARTIAL" | "RECEIVED" | "CANCELLED";
  expectedAt: string | null;
  totalCost: string;
  supplierInvoiceNo: string | null;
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
  attachments: {
    id: string;
    filename: string;
    mimeType: string;
    size: number;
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

function StatusBadge({ status }: { status: PurchaseRow["status"] }) {
  const t = useT();
  const label: Record<PurchaseRow["status"], string> = {
    DRAFT: t.purchase.draft,
    PENDING_APPROVAL: t.purchase.pendingApproval,
    ORDERED: t.purchase.ordered,
    PARTIAL: t.purchase.partial,
    RECEIVED: t.purchase.received,
    CANCELLED: t.purchase.cancelled,
  };
  const variant =
    status === "RECEIVED"
      ? "success"
      : status === "DRAFT" || status === "PENDING_APPROVAL"
        ? "warning"
        : status === "CANCELLED"
          ? "outline"
          : "secondary";
  return <Badge variant={variant}>{label[status]}</Badge>;
}

/** ລໍຖ້າຮັບ ແຕ່ກາຍກຳນົດຮັບແລ້ວ */
function isOverdue(p: PurchaseRow): boolean {
  if (p.status !== "ORDERED" && p.status !== "PARTIAL") return false;
  if (!p.expectedAt) return false;
  const due = new Date(p.expectedAt);
  due.setHours(23, 59, 59, 999);
  return due.getTime() < Date.now();
}

export function PurchasesClient({
  purchases,
  suppliers,
  products,
  canManage,
  canEdit,
}: {
  purchases: PurchaseRow[];
  suppliers: Option[];
  products: PickerProduct[];
  /** ອະນຸມັດ / ຍົກເລີກ (MANAGE) */
  canManage: boolean;
  /** ສ້າງ PO (EDIT) */
  canEdit: boolean;
}) {
  const t = useT();
  const [query, setQuery] = useState("");
  const [dialogOpen, setDialogOpen] = useState(false);
  // เก็บแค่ id — ตัวข้อมูล derive จาก props จะได้อัปเดตเองหลังแนบ/ลบไฟล์
  const [viewingId, setViewingId] = useState<string | null>(null);
  const viewing = viewingId
    ? (purchases.find((p) => p.id === viewingId) ?? null)
    : null;
  const [confirming, setConfirming] = useState<{
    purchase: PurchaseRow;
    action: "approve" | "cancel";
  } | null>(null);
  const [pending, startTransition] = useTransition();
  const fileRef = useRef<HTMLInputElement>(null);

  const [supplierId, setSupplierId] = useState("");
  const [invoiceNo, setInvoiceNo] = useState("");
  const [note, setNote] = useState("");
  const [expectedAt, setExpectedAt] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "approval" | "receiving" | "overdue">("all");
  const [items, setItems] = useState<ItemForm[]>([]);

  /** แนบไฟล์ใบบิล — ย่อรูปก่อนอัปโหลด */
  function uploadFiles(purchaseId: string, files: FileList | null) {
    if (!files || files.length === 0) return;
    const list = [...files];
    startTransition(async () => {
      for (const raw of list) {
        const file = await compressImage(raw);
        const fd = new FormData();
        fd.set("purchaseId", purchaseId);
        fd.set("file", file);
        const res = await addPurchaseAttachment(fd);
        if (!res.ok) {
          toast.error(`${raw.name}: ${res.error}`);
          return;
        }
      }
      toast.success(t.saveSuccess);
    });
  }

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return purchases.filter((p) => {
      if (statusFilter === "approval" && p.status !== "PENDING_APPROVAL" && p.status !== "DRAFT") return false;
      if (statusFilter === "receiving" && p.status !== "ORDERED" && p.status !== "PARTIAL") return false;
      if (statusFilter === "overdue" && !isOverdue(p)) return false;
      if (!q) return true;
      return p.code.toLowerCase().includes(q) || p.supplier.name.toLowerCase().includes(q);
    });
  }, [purchases, query, statusFilter]);

  const formTotal = items.reduce(
    (sum, i) => sum + Number(i.qty || 0) * Number(i.unitCost || 0),
    0
  );

  function openNew() {
    setSupplierId(suppliers[0]?.id ?? "");
    setInvoiceNo("");
    setNote("");
    setExpectedAt("");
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

  function submit() {
    if (!supplierId) return toast.error(t.required);
    if (items.length === 0 || items.some((i) => !i.productId || !i.qty)) {
      return toast.error(t.required);
    }
    const payload: PurchaseInput = {
      supplierId,
      supplierInvoiceNo: invoiceNo || undefined,
      note: note || undefined,
      expectedAt: expectedAt || undefined,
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
        action === "approve"
          ? await approvePurchase(purchase.id)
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
        <div className="flex flex-wrap gap-1" role="group" aria-label={t.status}>
          {(["all", "approval", "receiving", "overdue"] as const).map((f) => (
            <Button
              key={f}
              size="sm"
              variant={statusFilter === f ? "default" : "outline"}
              aria-pressed={statusFilter === f}
              onClick={() => setStatusFilter(f)}
            >
              {f === "all"
                ? t.all
                : f === "approval"
                  ? t.purchase.pendingApproval
                  : f === "receiving"
                    ? t.purchase.ordered
                    : t.purchase.overdue}
            </Button>
          ))}
        </div>
        {canEdit && (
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
                  {isOverdue(p) && (
                    <Badge variant="destructive" className="ml-1">
                      {t.purchase.overdue}
                    </Badge>
                  )}
                </TableCell>
                <TableCell className="text-right">
                  <Button variant="ghost" size="icon-sm" onClick={() => setViewingId(p.id)}>
                    <Eye className="size-4" />
                  </Button>
                  {canManage && (p.status === "DRAFT" || p.status === "PENDING_APPROVAL") && (
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      title={t.purchase.approve}
                      aria-label={t.purchase.approve}
                      onClick={() => setConfirming({ purchase: p, action: "approve" })}
                    >
                      <PackageCheck className="size-4 text-green-600" />
                    </Button>
                  )}
                  {canManage && (p.status === "DRAFT" || p.status === "PENDING_APPROVAL" || p.status === "ORDERED") && (
                    <>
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
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-[min(42rem,calc(100%-2rem))]">
          <DialogHeader>
            <DialogTitle>
              {t.add} — {t.purchase.title}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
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
              <div className="space-y-1.5">
                <Label>{t.purchase.invoiceNo}</Label>
                <Input
                  value={invoiceNo}
                  onChange={(e) => setInvoiceNo(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="po-expected">{t.purchase.expectedAt}</Label>
                <Input id="po-expected" type="date" value={expectedAt} onChange={(e) => setExpectedAt(e.target.value)} />
              </div>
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
              {items.length === 0 && (
                <div className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
                  {t.emptyItems}
                </div>
              )}
              {items.length > 0 && (
                <div className="hidden gap-2 text-xs font-medium text-muted-foreground md:grid md:grid-cols-[minmax(0,1fr)_5.5rem_4.5rem_6.5rem_7.5rem]">
                  <span>{t.product.title}</span>
                  <span>{t.unit.title}</span>
                  <span>{t.purchase.qty}</span>
                  <span>{t.purchase.unitCost}</span>
                  <span className="pr-8 text-right">{t.total}</span>
                </div>
              )}
              {items.map((item, i) => {
                const lineTotal =
                  Number(item.qty || 0) * Number(item.unitCost || 0);
                return (
                  <div
                    key={i}
                    className="grid grid-cols-2 items-end gap-2 rounded-lg border bg-muted/30 p-2.5 md:grid-cols-[minmax(0,1fr)_5.5rem_4.5rem_6.5rem_7.5rem] md:items-center md:rounded-none md:border-0 md:bg-transparent md:p-0"
                  >
                    <div className="col-span-2 space-y-1 md:col-span-1">
                      <Label className="text-xs text-muted-foreground md:hidden">
                        {t.product.title}
                      </Label>
                      <ProductPicker
                        products={products}
                        value={item.productId}
                        onSelect={(p) => selectProduct(i, p)}
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs text-muted-foreground md:hidden">
                        {t.unit.title}
                      </Label>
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
                      <Label className="text-xs text-muted-foreground md:hidden">
                        {t.purchase.qty}
                      </Label>
                      <Input
                        type="number"
                        min={0}
                        step="any"
                        placeholder="0"
                        value={item.qty}
                        onChange={(e) => setItem(i, { qty: e.target.value })}
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs text-muted-foreground md:hidden">
                        {t.purchase.unitCost}
                      </Label>
                      <Input
                        type="number"
                        min={0}
                        step="any"
                        placeholder="0"
                        value={item.unitCost}
                        onChange={(e) => setItem(i, { unitCost: e.target.value })}
                      />
                    </div>
                    <div className="flex items-center justify-end gap-1">
                      <span className="truncate text-sm font-medium tabular-nums">
                        {lineTotal > 0 ? formatMoney(lineTotal) : "—"}
                      </span>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        className="shrink-0 text-muted-foreground hover:text-destructive"
                        onClick={() =>
                          setItems((list) => list.filter((_, j) => j !== i))
                        }
                      >
                        <X className="size-4" />
                      </Button>
                    </div>
                  </div>
                );
              })}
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
              <Button type="button" disabled={pending} onClick={() => submit()}>
                {t.purchase.submitForApproval}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* ລາຍລະອຽດໃບຮັບ */}
      <Dialog open={!!viewing} onOpenChange={(o) => !o && setViewingId(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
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
              {viewing.supplierInvoiceNo && (
                <div className="text-muted-foreground">
                  {t.purchase.invoiceNo}:{" "}
                  <span className="font-mono text-foreground">
                    {viewing.supplierInvoiceNo}
                  </span>
                </div>
              )}
              {viewing.note && (
                <div className="text-muted-foreground">
                  {t.note}: {viewing.note}
                </div>
              )}

              {/* ຫຼັກຖານໃບບິນຜູ້ສະໜອງ */}
              <div className="space-y-2 rounded-lg border p-3">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 font-medium">
                    <Paperclip className="size-4" />
                    {t.purchase.attachments} ({viewing.attachments.length})
                  </span>
                  {canManage && (
                    <>
                      <input
                        ref={fileRef}
                        type="file"
                        accept="image/*,application/pdf"
                        multiple
                        className="hidden"
                        onChange={(e) => {
                          uploadFiles(viewing.id, e.target.files);
                          e.target.value = "";
                        }}
                      />
                      <Button
                        variant="outline"
                        size="xs"
                        disabled={pending}
                        onClick={() => fileRef.current?.click()}
                      >
                        <Plus className="size-3" />
                        {t.purchase.attach}
                      </Button>
                    </>
                  )}
                </div>
                {viewing.attachments.length === 0 && (
                  <div className="text-center text-xs text-muted-foreground">
                    {t.noData}
                  </div>
                )}
                <div className="grid grid-cols-3 gap-2">
                  {viewing.attachments.map((a) => (
                    <div key={a.id} className="group relative">
                      <a
                        href={`/api/attachments/${a.id}`}
                        target="_blank"
                        rel="noreferrer"
                        className="block overflow-hidden rounded-md border"
                      >
                        {a.mimeType.startsWith("image/") ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={`/api/attachments/${a.id}`}
                            alt={a.filename}
                            className="h-24 w-full object-cover"
                          />
                        ) : (
                          <div className="flex h-24 flex-col items-center justify-center gap-1 text-xs text-muted-foreground">
                            <FileText className="size-6" />
                            PDF
                          </div>
                        )}
                      </a>
                      {canManage && (
                        <Button
                          variant="destructive"
                          size="icon-sm"
                          className="absolute -right-1.5 -top-1.5 hidden size-5 group-hover:flex"
                          disabled={pending}
                          onClick={() =>
                            startTransition(async () => {
                              const res = await deletePurchaseAttachment(a.id);
                              if (res.ok) toast.success(t.saveSuccess);
                              else toast.error(res.error);
                            })
                          }
                        >
                          <Trash2 className="size-3" />
                        </Button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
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
              {confirming?.action === "approve"
                ? `${t.purchase.approve} — ${confirming.purchase.code}?`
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
