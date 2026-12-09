"use client";

import { useMemo, useState, useTransition } from "react";
import { format } from "date-fns";
import { ClipboardEdit, Search, TriangleAlert, X } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { ProductPicker, type PickerProduct } from "@/components/shared/product-picker";
import { adjustStock } from "@/modules/warehouse/actions/stock";
import { formatQty } from "@/core/currency";
import { useT } from "@/core/i18n/client";

type StockProduct = PickerProduct & {
  minStock: string;
  /** ຈອງໂດຍໃບສັ່ງຂາຍ (ຫົວໜ່ວຍຖານ) */
  reserved: number;
  category: { name: string };
};

type MovementRow = {
  id: string;
  productId: string;
  type: "PURCHASE" | "SALE" | "RETURN" | "ADJUST";
  qtyBase: string;
  balance: string;
  note: string | null;
  createdAt: string;
  product: { name: string; baseUnit: { name: string } };
  user: { name: string };
};

function TypeBadge({ type }: { type: MovementRow["type"] }) {
  const t = useT();
  const label: Record<MovementRow["type"], string> = {
    PURCHASE: t.stock.movementIn,
    SALE: t.stock.movementOut,
    RETURN: t.stock.movementReturn,
    ADJUST: t.stock.movementAdjust,
  };
  const variant =
    type === "PURCHASE" || type === "RETURN"
      ? "default"
      : type === "SALE"
        ? "secondary"
        : "outline";
  return <Badge variant={variant}>{label[type]}</Badge>;
}

export function StockClient({
  products,
  movements,
  canManage,
}: {
  products: StockProduct[];
  movements: MovementRow[];
  canManage: boolean;
}) {
  const t = useT();
  const [query, setQuery] = useState("");
  const [catFilter, setCatFilter] = useState("all");
  const [lowOnly, setLowOnly] = useState(false);
  const [adjusting, setAdjusting] = useState<StockProduct | null>(null);
  const [actualQty, setActualQty] = useState("");
  const [note, setNote] = useState("");
  const [cardProductId, setCardProductId] = useState("");
  const [pending, startTransition] = useTransition();

  const lowCount = useMemo(
    () => products.filter((p) => Number(p.stockQty) < Number(p.minStock)).length,
    [products]
  );

  const categoryNames = useMemo(
    () => [...new Set(products.map((p) => p.category.name))].sort(),
    [products]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return products.filter((p) => {
      if (catFilter !== "all" && p.category.name !== catFilter) return false;
      if (lowOnly && Number(p.stockQty) >= Number(p.minStock)) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.category.name.toLowerCase().includes(q)
      );
    });
  }, [products, query, lowOnly, catFilter]);

  const cardMovements = useMemo(
    () =>
      cardProductId
        ? movements.filter((m) => m.productId === cardProductId)
        : movements,
    [movements, cardProductId]
  );

  function openAdjust(p: StockProduct) {
    setAdjusting(p);
    setActualQty(p.stockQty);
    setNote("");
  }

  function submitAdjust() {
    if (!adjusting) return;
    startTransition(async () => {
      const res = await adjustStock({
        productId: adjusting.id,
        actualQty,
        note: note || undefined,
      });
      if (res.ok) {
        toast.success(t.saveSuccess);
        setAdjusting(null);
      } else toast.error(res.error);
    });
  }

  const diff = adjusting
    ? Number(actualQty || 0) - Number(adjusting.stockQty)
    : 0;

  return (
    <Tabs defaultValue="overview">
      <TabsList>
        <TabsTrigger value="overview">{t.stock.title}</TabsTrigger>
        <TabsTrigger value="card">{t.stock.stockCard}</TabsTrigger>
      </TabsList>

      <TabsContent value="overview" className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative max-w-sm flex-1">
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
              {categoryNames.map((name) => (
                <SelectItem key={name} value={name}>
                  {name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button
            variant={lowOnly ? "default" : "outline"}
            size="sm"
            onClick={() => setLowOnly((v) => !v)}
          >
            <TriangleAlert className="size-4" />
            {t.stock.lowStock} ({lowCount})
          </Button>
        </div>

        <div className="overflow-x-auto rounded-lg border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t.product.sku}</TableHead>
                <TableHead>{t.product.name}</TableHead>
                <TableHead className="hidden md:table-cell">{t.product.category}</TableHead>
                <TableHead className="text-right">{t.stock.balance}</TableHead>
                <TableHead className="hidden text-right md:table-cell">
                  {t.product.minStock}
                </TableHead>
                {canManage && <TableHead className="w-16 text-right">{t.actions}</TableHead>}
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
                  <TableRow key={p.id}>
                    <TableCell className="font-mono text-xs">{p.sku}</TableCell>
                    <TableCell className="font-medium">{p.name}</TableCell>
                    <TableCell className="hidden md:table-cell">{p.category.name}</TableCell>
                    <TableCell className="text-right">
                      <span className="inline-flex items-center gap-1">
                        {low && <TriangleAlert className="size-3.5 text-amber-500" />}
                        {formatQty(p.stockQty)} {p.baseUnit.name}
                      </span>
                      {p.reserved > 0 && (
                        <span className="block text-xs text-muted-foreground">
                          {t.stockExtra.reserved} {formatQty(p.reserved)} · {t.stockExtra.available}{" "}
                          {formatQty(Number(p.stockQty) - p.reserved)}
                        </span>
                      )}
                    </TableCell>
                    <TableCell className="hidden text-right md:table-cell">
                      {formatQty(p.minStock)}
                    </TableCell>
                    {canManage && (
                      <TableCell className="text-right">
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          title={t.stock.adjust}
                          onClick={() => openAdjust(p)}
                        >
                          <ClipboardEdit className="size-4" />
                        </Button>
                      </TableCell>
                    )}
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      </TabsContent>

      <TabsContent value="card" className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="w-full max-w-sm">
            <ProductPicker
              products={products}
              value={cardProductId}
              onSelect={(p) => setCardProductId(p.id)}
              placeholder={t.all}
            />
          </div>
          {cardProductId && (
            <Button variant="ghost" size="icon-sm" onClick={() => setCardProductId("")}>
              <X className="size-4" />
            </Button>
          )}
        </div>

        <div className="overflow-x-auto rounded-lg border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t.date}</TableHead>
                <TableHead>{t.product.name}</TableHead>
                <TableHead>{t.status}</TableHead>
                <TableHead className="text-right">{t.sale.qty}</TableHead>
                <TableHead className="text-right">{t.stock.balance}</TableHead>
                <TableHead className="hidden md:table-cell">{t.user.name}</TableHead>
                <TableHead className="hidden md:table-cell">{t.note}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {cardMovements.length === 0 && (
                <TableRow>
                  <TableCell colSpan={7} className="text-center text-muted-foreground">
                    {t.noData}
                  </TableCell>
                </TableRow>
              )}
              {cardMovements.map((m) => {
                const qty = Number(m.qtyBase);
                return (
                  <TableRow key={m.id}>
                    <TableCell className="whitespace-nowrap">
                      {format(new Date(m.createdAt), "dd/MM/yyyy HH:mm")}
                    </TableCell>
                    <TableCell>{m.product.name}</TableCell>
                    <TableCell>
                      <TypeBadge type={m.type} />
                    </TableCell>
                    <TableCell
                      className={`text-right ${qty < 0 ? "text-destructive" : "text-green-600"}`}
                    >
                      {qty > 0 ? "+" : ""}
                      {formatQty(m.qtyBase)} {m.product.baseUnit.name}
                    </TableCell>
                    <TableCell className="text-right">{formatQty(m.balance)}</TableCell>
                    <TableCell className="hidden md:table-cell">{m.user.name}</TableCell>
                    <TableCell className="hidden text-muted-foreground md:table-cell">
                      {m.note ?? ""}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      </TabsContent>

      {/* ປັບປຸງສະຕັອກ */}
      <Dialog open={!!adjusting} onOpenChange={(o) => !o && setAdjusting(null)}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>
              {t.stock.adjust} — {adjusting?.name}
            </DialogTitle>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              submitAdjust();
            }}
            className="space-y-3"
          >
            <div className="text-sm text-muted-foreground">
              {t.stock.balance}: {adjusting && formatQty(adjusting.stockQty)}{" "}
              {adjusting?.baseUnit.name}
            </div>
            <div className="space-y-1.5">
              <Label>
                {t.stock.actualQty} ({adjusting?.baseUnit.name})
              </Label>
              <Input
                type="number"
                min={0}
                step="any"
                value={actualQty}
                onChange={(e) => setActualQty(e.target.value)}
                required
                autoFocus
              />
            </div>
            <div className="text-sm">
              {t.stock.diff}:{" "}
              <span className={diff < 0 ? "text-destructive" : diff > 0 ? "text-green-600" : ""}>
                {diff > 0 ? "+" : ""}
                {formatQty(diff)}
              </span>
            </div>
            <div className="space-y-1.5">
              <Label>{t.note}</Label>
              <Textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setAdjusting(null)}>
                {t.cancel}
              </Button>
              <Button type="submit" disabled={pending}>
                {t.save}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </Tabs>
  );
}
