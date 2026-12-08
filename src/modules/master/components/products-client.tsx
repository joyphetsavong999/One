"use client";

import { useMemo, useState, useTransition } from "react";
import { Pencil, Plus, Search, Trash2, TriangleAlert, X } from "lucide-react";
import { toast } from "sonner";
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
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { saveProduct, deleteProduct, type ProductInput } from "@/modules/master/actions/products";
import { enterAdvance } from "@/core/enter-advance";
import { formatMoney, formatQty } from "@/core/currency";
import { useT } from "@/core/i18n/client";

type Option = { id: string; name: string };

export type ProductRow = {
  id: string;
  sku: string;
  barcode: string | null;
  name: string;
  size: string | null;
  description: string | null;
  categoryId: string;
  baseUnitId: string;
  weightPerUnit: string | null;
  costPrice: string;
  sellPrice: string;
  stockQty: string;
  minStock: string;
  isActive: boolean;
  image: string | null;
  category: { name: string };
  baseUnit: { name: string };
  units: {
    unitId: string;
    factor: string;
    sellPrice: string;
    barcode: string | null;
    unit: { name: string };
  }[];
};

type UnitRowForm = {
  unitId: string;
  factor: string;
  sellPrice: string;
  barcode: string;
};

type ProductForm = {
  id?: string;
  sku: string;
  barcode: string;
  name: string;
  size: string;
  description: string;
  categoryId: string;
  baseUnitId: string;
  weightPerUnit: string;
  costPrice: string;
  sellPrice: string;
  minStock: string;
  isActive: boolean;
  image: string;
  units: UnitRowForm[];
};

const EMPTY_FORM: ProductForm = {
  sku: "",
  barcode: "",
  name: "",
  size: "",
  description: "",
  categoryId: "",
  baseUnitId: "",
  weightPerUnit: "",
  costPrice: "0",
  sellPrice: "0",
  minStock: "0",
  isActive: true,
  image: "",
  units: [],
};

/** ຫຍໍ້ຮູບຝັ່ງ client (canvas) → data URL ຂະໜາດນ້ອຍ ກ່ອນສົ່ງເກັບ */
function resizeImage(file: File, max: number): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, max / Math.max(img.width, img.height));
      const w = Math.round(img.width * scale);
      const h = Math.round(img.height * scale);
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d");
      URL.revokeObjectURL(url);
      if (!ctx) return reject(new Error("no ctx"));
      ctx.drawImage(img, 0, 0, w, h);
      resolve(canvas.toDataURL("image/jpeg", 0.8));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("bad image"));
    };
    img.src = url;
  });
}

export function ProductsClient({
  products,
  categories,
  units,
  canManage,
}: {
  products: ProductRow[];
  categories: Option[];
  units: Option[];
  canManage: boolean;
}) {
  const t = useT();
  const [query, setQuery] = useState("");
  const [catFilter, setCatFilter] = useState("all");
  const [form, setForm] = useState<ProductForm>(EMPTY_FORM);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [deleting, setDeleting] = useState<ProductRow | null>(null);
  const [pending, startTransition] = useTransition();

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return products.filter((p) => {
      if (catFilter !== "all" && p.categoryId !== catFilter) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.barcode?.toLowerCase().includes(q)
      );
    });
  }, [products, query, catFilter]);

  function openNew() {
    setForm(EMPTY_FORM);
    setDialogOpen(true);
  }
  function openEdit(p: ProductRow) {
    setForm({
      id: p.id,
      sku: p.sku,
      barcode: p.barcode ?? "",
      name: p.name,
      size: p.size ?? "",
      description: p.description ?? "",
      categoryId: p.categoryId,
      baseUnitId: p.baseUnitId,
      weightPerUnit: p.weightPerUnit ?? "",
      costPrice: p.costPrice,
      sellPrice: p.sellPrice,
      minStock: p.minStock,
      isActive: p.isActive,
      image: p.image ?? "",
      units: p.units.map((u) => ({
        unitId: u.unitId,
        factor: u.factor,
        sellPrice: u.sellPrice,
        barcode: u.barcode ?? "",
      })),
    });
    setDialogOpen(true);
  }

  function submit() {
    const payload: ProductInput = {
      ...form,
      weightPerUnit: form.weightPerUnit || undefined,
      units: form.units,
    };
    startTransition(async () => {
      const res = await saveProduct(payload);
      if (res.ok) {
        toast.success(t.saveSuccess);
        setDialogOpen(false);
      } else toast.error(res.error);
    });
  }

  function confirmDelete() {
    if (!deleting) return;
    startTransition(async () => {
      const res = await deleteProduct(deleting.id);
      if (res.ok) toast.success(t.saveSuccess);
      else toast.error(res.error);
      setDeleting(null);
    });
  }

  function setUnitRow(i: number, patch: Partial<UnitRowForm>) {
    setForm((f) => ({
      ...f,
      units: f.units.map((u, j) => (j === i ? { ...u, ...patch } : u)),
    }));
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            className="pl-8"
            placeholder={t.search}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <Select value={catFilter} onValueChange={setCatFilter}>
          <SelectTrigger className="w-36">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t.all}</SelectItem>
            {categories.map((c) => (
              <SelectItem key={c.id} value={c.id}>
                {c.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {canManage && (
          <Button size="sm" onClick={openNew} className="ml-auto">
            <Plus className="size-4" />
            {t.add}
          </Button>
        )}
      </div>

      <div className="overflow-x-auto rounded-lg border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t.product.sku}</TableHead>
              <TableHead>{t.product.name}</TableHead>
              <TableHead className="hidden md:table-cell">
                {t.product.category}
              </TableHead>
              <TableHead className="text-right">{t.product.stockQty}</TableHead>
              <TableHead className="text-right">{t.product.sellPrice}</TableHead>
              {canManage && (
                <TableHead className="w-24 text-right">{t.actions}</TableHead>
              )}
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
            {filtered.map((p) => {
              const low = Number(p.stockQty) < Number(p.minStock);
              return (
                <TableRow key={p.id} className={!p.isActive ? "opacity-50" : ""}>
                  <TableCell className="font-mono text-xs">{p.sku}</TableCell>
                  <TableCell>
                    <div className="font-medium">{p.name}</div>
                    {p.units.length > 0 && (
                      <div className="text-xs text-muted-foreground">
                        {p.units
                          .map((u) => `1 ${u.unit.name} = ${formatQty(u.factor)} ${p.baseUnit.name}`)
                          .join(", ")}
                      </div>
                    )}
                  </TableCell>
                  <TableCell className="hidden md:table-cell">
                    {p.category.name}
                  </TableCell>
                  <TableCell className="text-right">
                    <span className="inline-flex items-center gap-1">
                      {low && <TriangleAlert className="size-3.5 text-amber-500" />}
                      {formatQty(p.stockQty)} {p.baseUnit.name}
                    </span>
                  </TableCell>
                  <TableCell className="text-right">
                    {formatMoney(p.sellPrice)}
                  </TableCell>
                  {canManage && (
                    <TableCell className="text-right">
                      <Button variant="ghost" size="icon-sm" onClick={() => openEdit(p)}>
                        <Pencil className="size-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        onClick={() => setDeleting(p)}
                      >
                        <Trash2 className="size-4 text-destructive" />
                      </Button>
                    </TableCell>
                  )}
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {form.id ? t.edit : t.add} — {t.product.title}
            </DialogTitle>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              submit();
            }}
            onKeyDown={enterAdvance}
            className="space-y-3"
          >
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>{t.product.sku}</Label>
                <Input
                  value={form.sku}
                  onChange={(e) => setForm({ ...form, sku: e.target.value })}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label>{t.product.barcode}</Label>
                <Input
                  value={form.barcode}
                  onChange={(e) => setForm({ ...form, barcode: e.target.value })}
                />
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>{t.product.name}</Label>
                <Input
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label>{t.product.size}</Label>
                <Input
                  value={form.size}
                  placeholder="12mm*10m"
                  onChange={(e) => setForm({ ...form, size: e.target.value })}
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>{t.product.description}</Label>
              <Textarea
                rows={2}
                value={form.description}
                placeholder={t.product.descriptionHint}
                onChange={(e) =>
                  setForm({ ...form, description: e.target.value })
                }
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>{t.product.category}</Label>
                <Select
                  value={form.categoryId}
                  onValueChange={(v) => setForm({ ...form, categoryId: v })}
                  required
                >
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {categories.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>{t.product.baseUnit}</Label>
                <Select
                  value={form.baseUnitId}
                  onValueChange={(v) => setForm({ ...form, baseUnitId: v })}
                  required
                >
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {units.map((u) => (
                      <SelectItem key={u.id} value={u.id}>
                        {u.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>{t.product.costPrice}</Label>
                <Input
                  type="number"
                  min={0}
                  step="any"
                  value={form.costPrice}
                  onChange={(e) => setForm({ ...form, costPrice: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label>{t.product.sellPrice}</Label>
                <Input
                  type="number"
                  min={0}
                  step="any"
                  value={form.sellPrice}
                  onChange={(e) => setForm({ ...form, sellPrice: e.target.value })}
                />
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>{t.product.weightPerUnit}</Label>
                <Input
                  type="number"
                  min={0}
                  step="any"
                  value={form.weightPerUnit}
                  onChange={(e) =>
                    setForm({ ...form, weightPerUnit: e.target.value })
                  }
                />
              </div>
              <div className="space-y-1.5">
                <Label>{t.product.minStock}</Label>
                <Input
                  type="number"
                  min={0}
                  step="any"
                  value={form.minStock}
                  onChange={(e) => setForm({ ...form, minStock: e.target.value })}
                />
              </div>
            </div>

            {/* ຮູບສິນຄ້າ — ຫຍໍ້ຝັ່ງ client ກ່ອນເກັບ */}
            <div className="space-y-1.5">
              <Label>{t.product.image}</Label>
              <div className="flex items-center gap-3">
                {form.image ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={form.image}
                    alt=""
                    className="size-16 rounded-md border object-cover"
                  />
                ) : (
                  <div className="flex size-16 items-center justify-center rounded-md border text-[10px] text-muted-foreground">
                    {t.product.image}
                  </div>
                )}
                <div className="flex flex-col gap-1.5">
                  <Input
                    type="file"
                    accept="image/*"
                    className="h-8 text-xs"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (f) {
                        try {
                          const d = await resizeImage(f, 256);
                          setForm((s) => ({ ...s, image: d }));
                        } catch {
                          toast.error(t.saveError);
                        }
                      }
                      e.target.value = "";
                    }}
                  />
                  {form.image && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="xs"
                      className="w-fit text-destructive"
                      onClick={() => setForm((s) => ({ ...s, image: "" }))}
                    >
                      {t.delete}
                    </Button>
                  )}
                </div>
              </div>
            </div>

            {/* หน่วยขายเพิ่มเติม */}
            <div className="space-y-2 rounded-lg border p-3">
              <div className="flex items-center justify-between">
                <Label>{t.product.units}</Label>
                <Button
                  type="button"
                  variant="outline"
                  size="xs"
                  onClick={() =>
                    setForm((f) => ({
                      ...f,
                      units: [
                        ...f.units,
                        { unitId: "", factor: "", sellPrice: "", barcode: "" },
                      ],
                    }))
                  }
                >
                  <Plus className="size-3" />
                  {t.product.addUnit}
                </Button>
              </div>
              {form.units.map((u, i) => (
                <div key={i} className="flex items-end gap-2">
                  <div className="w-28 space-y-1">
                    {i === 0 && <Label className="text-xs">{t.unit.title}</Label>}
                    <Select
                      value={u.unitId}
                      onValueChange={(v) => setUnitRow(i, { unitId: v })}
                    >
                      <SelectTrigger className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {units
                          .filter((x) => x.id !== form.baseUnitId)
                          .map((x) => (
                            <SelectItem key={x.id} value={x.id}>
                              {x.name}
                            </SelectItem>
                          ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="flex-1 space-y-1">
                    {i === 0 && (
                      <Label className="text-xs">{t.product.unitFactor}</Label>
                    )}
                    <Input
                      type="number"
                      min={0}
                      step="any"
                      placeholder="10"
                      value={u.factor}
                      onChange={(e) => setUnitRow(i, { factor: e.target.value })}
                      required
                    />
                  </div>
                  <div className="flex-1 space-y-1">
                    {i === 0 && (
                      <Label className="text-xs">{t.product.sellPrice}</Label>
                    )}
                    <Input
                      type="number"
                      min={0}
                      step="any"
                      value={u.sellPrice}
                      onChange={(e) => setUnitRow(i, { sellPrice: e.target.value })}
                      required
                    />
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    onClick={() =>
                      setForm((f) => ({
                        ...f,
                        units: f.units.filter((_, j) => j !== i),
                      }))
                    }
                  >
                    <X className="size-4" />
                  </Button>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Switch
                  checked={form.isActive}
                  onCheckedChange={(v) => setForm({ ...form, isActive: v })}
                />
                <Label>{t.product.active}</Label>
              </div>
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setDialogOpen(false)}
                >
                  {t.cancel}
                </Button>
                <Button type="submit" disabled={pending}>
                  {t.save}
                </Button>
              </div>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!deleting} onOpenChange={(o) => !o && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {t.deleteConfirm} — {deleting?.name}
            </AlertDialogTitle>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t.cancel}</AlertDialogCancel>
            <AlertDialogAction onClick={confirmDelete} disabled={pending}>
              {t.delete}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
