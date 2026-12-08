"use client";

import { useState } from "react";
import { ClipboardList } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { PickerProduct } from "@/components/shared/product-picker";
import { formatMoney, formatQty } from "@/core/currency";
import { useT } from "@/core/i18n/client";
import { NewRequestDialog } from "./requests-client";

type Row = {
  id: string;
  sku: string;
  name: string;
  unit: string;
  stock: number;
  onOrder: number;
  minStock: number;
  suggested: number;
  lastSupplier: string | null;
  lastCost: number | null;
};

export function ReorderClient({ rows, products, canRequest }: { rows: Row[]; products: PickerProduct[]; canRequest: boolean }) {
  const t = useT();
  const [selected, setSelected] = useState<Record<string, string>>(() =>
    Object.fromEntries(rows.map((r) => [r.id, String(r.suggested)]))
  );
  const [checked, setChecked] = useState<Set<string>>(() => new Set(rows.map((r) => r.id)));
  const [open, setOpen] = useState(false);

  if (rows.length === 0) {
    return <p className="rounded-lg border border-dashed p-8 text-center text-muted-foreground">{t.pr.noSuggestions}</p>;
  }
  return (
    <div className="space-y-3">
      <p className="text-xs text-muted-foreground">{t.pr.reorderHint}</p>
      <div className="overflow-x-auto rounded-lg border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-10" />
              <TableHead>{t.doc.product}</TableHead>
              <TableHead className="text-right">{t.pr.stock}</TableHead>
              <TableHead className="text-right">{t.pr.onOrder}</TableHead>
              <TableHead className="text-right">{t.pr.minStock}</TableHead>
              <TableHead>{t.pr.suggested}</TableHead>
              <TableHead>{t.pr.lastSupplier}</TableHead>
              <TableHead className="text-right">{t.pr.lastCost}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((r) => (
              <TableRow key={r.id}>
                <TableCell>
                  <Checkbox
                    aria-label={r.name}
                    checked={checked.has(r.id)}
                    onCheckedChange={(v) => {
                      const next = new Set(checked);
                      if (v) next.add(r.id);
                      else next.delete(r.id);
                      setChecked(next);
                    }}
                  />
                </TableCell>
                <TableCell>
                  <div className="font-medium">{r.name}</div>
                  <div className="font-mono text-xs text-muted-foreground">{r.sku}</div>
                </TableCell>
                <TableCell className="text-right">{formatQty(r.stock)}</TableCell>
                <TableCell className="text-right">{formatQty(r.onOrder)}</TableCell>
                <TableCell className="text-right">{formatQty(r.minStock)}</TableCell>
                <TableCell>
                  <div className="flex items-center gap-1">
                    <Input
                      className="h-10 w-24"
                      inputMode="decimal"
                      aria-label={`${r.name} — ${t.pr.suggested}`}
                      value={selected[r.id] ?? ""}
                      onChange={(e) => setSelected({ ...selected, [r.id]: e.target.value.replace(/[^\d.]/g, "") })}
                    />
                    <span className="text-xs text-muted-foreground">{r.unit}</span>
                  </div>
                </TableCell>
                <TableCell>{r.lastSupplier ?? "—"}</TableCell>
                <TableCell className="text-right">{r.lastCost !== null ? formatMoney(r.lastCost) : "—"}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      {canRequest && (
        <div className="flex justify-end">
          <Button disabled={checked.size === 0} onClick={() => setOpen(true)}>
            <ClipboardList className="size-4" />
            {t.pr.createFromSelected}
          </Button>
        </div>
      )}
      {open && (
        <NewRequestDialog
          products={products}
          open={open}
          onOpenChange={setOpen}
          initial={rows.filter((r) => checked.has(r.id)).map((r) => ({ productId: r.id, qtyBase: selected[r.id] || String(r.suggested) }))}
        />
      )}
    </div>
  );
}
