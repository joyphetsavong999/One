"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { format } from "date-fns";
import { ListChecks } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useT } from "@/core/i18n/client";
import { startStockCount } from "@/modules/warehouse/actions/counts";

type CountRow = {
  id: string;
  code: string;
  status: "COUNTING" | "POSTED" | "CANCELLED";
  note: string | null;
  createdAt: string;
  postedAt: string | null;
  user: { name: string };
  _count: { items: number };
};

export function CountStatus({ status }: { status: CountRow["status"] }) {
  const t = useT();
  return (
    <Badge variant={status === "COUNTING" ? "warning" : status === "POSTED" ? "success" : "outline"}>{t.stockExtra[status]}</Badge>
  );
}

export function CountsClient({
  counts,
  categories,
  canEdit,
}: {
  counts: CountRow[];
  categories: { id: string; name: string }[];
  canEdit: boolean;
}) {
  const t = useT();
  const router = useRouter();
  const [categoryId, setCategoryId] = useState("");
  const [note, setNote] = useState("");
  const [pending, startTransition] = useTransition();

  return (
    <div className="space-y-4">
      {canEdit && (
        <form
          className="flex flex-wrap items-end gap-3 rounded-xl border bg-card p-4"
          onSubmit={(e) => {
            e.preventDefault();
            startTransition(async () => {
              const res = await startStockCount({ categoryId: categoryId || undefined, note });
              if (res.ok && res.id) router.push(`/warehouse/counts/${res.id}`);
              else if (!res.ok) toast.error(res.error);
            });
          }}
        >
          <div className="space-y-1.5">
            <Label htmlFor="count-cat">{t.product.category}</Label>
            <select
              id="count-cat"
              className="h-10 min-w-48 rounded-md border bg-background px-2 text-sm"
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
            >
              <option value="">{t.stockExtra.allCategories}</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="count-note">{t.note}</Label>
            <Input id="count-note" className="h-10 w-64" value={note} onChange={(e) => setNote(e.target.value)} />
          </div>
          <Button type="submit" disabled={pending}>
            <ListChecks className="size-4" />
            {t.stockExtra.start}
          </Button>
        </form>
      )}
      <div className="overflow-x-auto rounded-lg border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t.sale.code}</TableHead>
              <TableHead>{t.date}</TableHead>
              <TableHead>{t.user.name}</TableHead>
              <TableHead>{t.note}</TableHead>
              <TableHead>{t.status}</TableHead>
              <TableHead className="text-right">{t.actions}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {counts.map((c) => (
              <TableRow key={c.id}>
                <TableCell className="font-mono text-xs">{c.code}</TableCell>
                <TableCell className="whitespace-nowrap">{format(new Date(c.createdAt), "dd/MM/yyyy HH:mm")}</TableCell>
                <TableCell>{c.user.name}</TableCell>
                <TableCell>
                  {c.note ?? "—"}{" "}
                  <span className="text-xs text-muted-foreground">({t.stockExtra.items.replace("{n}", String(c._count.items))})</span>
                </TableCell>
                <TableCell>
                  <CountStatus status={c.status} />
                </TableCell>
                <TableCell className="text-right">
                  <Button asChild size="sm" variant="outline">
                    <Link href={`/warehouse/counts/${c.id}`}>{t.stockExtra.open}</Link>
                  </Button>
                </TableCell>
              </TableRow>
            ))}
            {counts.length === 0 && (
              <TableRow>
                <TableCell colSpan={6} className="py-8 text-center text-muted-foreground">
                  {t.noData}
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
