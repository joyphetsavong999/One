"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { TriangleAlert } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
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
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatQty } from "@/core/currency";
import { useT } from "@/core/i18n/client";
import { cancelStockCount, postStockCount, saveCountedQty } from "@/modules/warehouse/actions/counts";
import { movedDuringCount, summarizeCount } from "@/modules/warehouse/lib/count";
import { CountStatus } from "./counts-client";

type Item = {
  id: string;
  systemQty: string;
  countedQty: string | null;
  product: { name: string; sku: string; stockQty: string; baseUnit: { name: string }; category: { name: string } };
};

export function CountSheet({
  count,
  canManage,
}: {
  count: { id: string; code: string; status: "COUNTING" | "POSTED" | "CANCELLED"; items: Item[] };
  canManage: boolean;
}) {
  const t = useT();
  const router = useRouter();
  const editable = count.status === "COUNTING";
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(count.items.map((i) => [i.id, i.countedQty === null ? "" : String(Number(i.countedQty))]))
  );
  const [confirm, setConfirm] = useState(false);
  const [pending, startTransition] = useTransition();

  const lines = count.items.map((i) => ({
    id: i.id,
    systemQty: Number(i.systemQty),
    currentQty: Number(i.product.stockQty),
    countedQty: values[i.id] === "" || values[i.id] === undefined ? null : Number(values[i.id]),
  }));
  const summary = useMemo(() => summarizeCount(lines), [lines]);

  function save(then?: () => void) {
    startTransition(async () => {
      const res = await saveCountedQty({
        countId: count.id,
        entries: lines.map((l) => ({ itemId: l.id, countedQty: l.countedQty })),
      });
      if (res.ok) {
        if (then) then();
        else toast.success(t.saveSuccess);
      } else toast.error(res.error);
    });
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <CountStatus status={count.status} />
        <span className="text-sm text-muted-foreground">
          {t.stockExtra.summary
            .replace("{counted}", String(summary.counted))
            .replace("{total}", String(summary.total))
            .replace("{differing}", String(summary.differing))}
        </span>
      </div>
      {editable && <p className="text-xs text-muted-foreground">{t.stockExtra.countHint}</p>}
      <div className="overflow-x-auto rounded-lg border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t.doc.product}</TableHead>
              <TableHead className="text-right">{t.stockExtra.systemQty}</TableHead>
              <TableHead className="text-right">{t.stockExtra.currentQty}</TableHead>
              <TableHead>{t.stockExtra.countedQty}</TableHead>
              <TableHead className="text-right">{t.stockExtra.diff}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {count.items.map((i, idx) => {
              const l = lines[idx];
              const diff = l.countedQty === null ? null : l.countedQty - l.currentQty;
              const moved = movedDuringCount(l);
              return (
                <TableRow key={i.id}>
                  <TableCell>
                    <div className="font-medium">{i.product.name}</div>
                    <div className="text-xs text-muted-foreground">
                      {i.product.sku} · {i.product.category.name}
                    </div>
                  </TableCell>
                  <TableCell className="text-right">{formatQty(i.systemQty)}</TableCell>
                  <TableCell className="text-right">
                    <span className="inline-flex items-center gap-1">
                      {moved && editable && (
                        <TriangleAlert className="size-3.5 text-amber-500" aria-label={t.stockExtra.moved}>
                          <title>{t.stockExtra.moved}</title>
                        </TriangleAlert>
                      )}
                      {formatQty(i.product.stockQty)}
                    </span>
                  </TableCell>
                  <TableCell>
                    {editable ? (
                      <div className="flex items-center gap-1">
                        <Input
                          className="h-10 w-28"
                          inputMode="decimal"
                          aria-label={`${i.product.name} — ${t.stockExtra.countedQty}`}
                          value={values[i.id] ?? ""}
                          onChange={(e) => setValues({ ...values, [i.id]: e.target.value.replace(/[^\d.]/g, "") })}
                        />
                        <span className="text-xs text-muted-foreground">{i.product.baseUnit.name}</span>
                      </div>
                    ) : i.countedQty === null ? (
                      "—"
                    ) : (
                      formatQty(i.countedQty)
                    )}
                  </TableCell>
                  <TableCell
                    className={
                      diff === null || Math.abs(diff) < 1e-9
                        ? "text-right text-muted-foreground"
                        : diff < 0
                          ? "text-right font-medium text-destructive"
                          : "text-right font-medium text-amber-600"
                    }
                  >
                    {diff === null ? "—" : `${diff > 0 ? "+" : ""}${formatQty(diff)}`}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>
      {editable && (
        <div className="flex flex-wrap justify-end gap-2">
          {canManage && (
            <Button
              variant="outline"
              disabled={pending}
              onClick={() =>
                startTransition(async () => {
                  const res = await cancelStockCount(count.id);
                  if (res.ok) router.push("/warehouse/counts");
                  else toast.error(res.error);
                })
              }
            >
              {t.stockExtra.CANCELLED}
            </Button>
          )}
          <Button variant="secondary" disabled={pending} onClick={() => save()}>
            {t.stockExtra.saveCount}
          </Button>
          {canManage && (
            <Button disabled={pending || summary.counted === 0} onClick={() => save(() => setConfirm(true))}>
              {t.stockExtra.post}
            </Button>
          )}
        </div>
      )}
      <AlertDialog open={confirm} onOpenChange={setConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t.stockExtra.postConfirm.replace("{n}", String(summary.counted))}</AlertDialogTitle>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t.cancel}</AlertDialogCancel>
            <AlertDialogAction
              disabled={pending}
              onClick={() =>
                startTransition(async () => {
                  const res = await postStockCount(count.id);
                  if (res.ok) {
                    toast.success(t.stockExtra.posted.replace("{n}", String(res.adjusted ?? 0)));
                    router.refresh();
                  } else toast.error(res.error);
                  setConfirm(false);
                })
              }
            >
              {t.confirm}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
