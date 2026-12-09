"use client";

import { useMemo, useState, useTransition } from "react";
import { format } from "date-fns";
import { HandCoins, Search } from "lucide-react";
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
import { receivePayment } from "@/modules/sales/actions/payments";
import { CURRENCIES, formatMoney, type CurrencyCode } from "@/core/currency";
import { useT } from "@/core/i18n/client";

type DebtSale = {
  id: string;
  code: string;
  paymentStatus: "PAID" | "PARTIAL" | "UNPAID";
  total: string;
  paidAmount: string;
  createdAt: string;
  customer: { id: string; name: string; phone: string | null } | null;
  payments: {
    id: string;
    currency: "LAK" | "THB" | "USD";
    amount: string;
    amountForeign: string | null;
    paidAt: string;
  }[];
};

type DebtorGroup = {
  key: string;
  name: string;
  phone: string | null;
  billCount: number;
  outstanding: number;
  oldestDays: number; // ບິນຄ້າງເກົ່າສຸດ (ວັນ)
  sales: DebtSale[];
};

function daysSince(iso: string): number {
  return Math.floor((Date.now() - new Date(iso).getTime()) / 86400000);
}

export function DebtorsClient({ sales }: { sales: DebtSale[] }) {
  const t = useT();
  const [query, setQuery] = useState("");
  const [viewing, setViewing] = useState<DebtorGroup | null>(null);
  const [paying, setPaying] = useState<DebtSale | null>(null);
  const [method, setMethod] = useState<"CASH" | "TRANSFER">("CASH");
  const [currency, setCurrency] = useState<CurrencyCode>("LAK");
  const [amount, setAmount] = useState("");
  const [pending, startTransition] = useTransition();

  const groups = useMemo(() => {
    const map = new Map<string, DebtorGroup>();
    for (const s of sales) {
      const key = s.customer?.id ?? "__walkin__";
      const g = map.get(key) ?? {
        key,
        name: s.customer?.name ?? t.customer.walkIn,
        phone: s.customer?.phone ?? null,
        billCount: 0,
        outstanding: 0,
        oldestDays: 0,
        sales: [],
      };
      g.billCount += 1;
      g.outstanding += Number(s.total) - Number(s.paidAmount);
      g.oldestDays = Math.max(g.oldestDays, daysSince(s.createdAt));
      g.sales.push(s);
      map.set(key, g);
    }
    const q = query.trim().toLowerCase();
    return [...map.values()]
      .filter(
        (g) => !q || g.name.toLowerCase().includes(q) || g.phone?.includes(q)
      )
      .sort((a, b) => b.outstanding - a.outstanding);
  }, [sales, query, t.customer.walkIn]);

  const totalOutstanding = groups.reduce((sum, g) => sum + g.outstanding, 0);

  // ອາຍຸໜີ້ແບ່ງຕາມຊ່ວງ (ຈາກວັນທີບິນ)
  const aging = useMemo(() => {
    const buckets = { d30: 0, d60: 0, d90: 0, over: 0 };
    for (const s of sales) {
      const out = Number(s.total) - Number(s.paidAmount);
      const days = daysSince(s.createdAt);
      if (days <= 30) buckets.d30 += out;
      else if (days <= 60) buckets.d60 += out;
      else if (days <= 90) buckets.d90 += out;
      else buckets.over += out;
    }
    return buckets;
  }, [sales]);

  function openPay(s: DebtSale) {
    setPaying(s);
    setMethod("CASH");
    setCurrency("LAK");
    setAmount("");
  }

  function submitPay() {
    if (!paying) return;
    startTransition(async () => {
      const res = await receivePayment({
        saleId: paying.id,
        method,
        currency,
        amountReceived: amount,
      });
      if (res.ok) {
        toast.success(
          t.saveSuccess +
            (res.changeLak > 0
              ? ` | ${t.sale.change}: ${formatMoney(res.changeLak)} ₭`
              : ""),
          { duration: 6000 }
        );
        setPaying(null);
        setViewing(null);
      } else toast.error(res.error);
    });
  }

  const outstanding = paying
    ? Number(paying.total) - Number(paying.paidAmount)
    : 0;

  return (
    <div className="space-y-3">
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
        <div className="ml-auto text-sm">
          {t.debtor.outstanding}:{" "}
          <span className="font-bold text-destructive">
            {formatMoney(totalOutstanding)} ₭
          </span>
        </div>
      </div>

      {/* ອາຍຸໜີ້ */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {(
          [
            ["0–30", aging.d30, ""],
            ["31–60", aging.d60, "text-amber-600"],
            ["61–90", aging.d90, "text-orange-600"],
            ["90+", aging.over, "text-destructive"],
          ] as const
        ).map(([label, value, color]) => (
          <div key={label} className="rounded-lg border p-3">
            <div className="text-xs text-muted-foreground">
              {t.debtor.aging} {label} ວັນ
            </div>
            <div className={`text-lg font-bold ${color}`}>{formatMoney(value)} ₭</div>
          </div>
        ))}
      </div>

      <div className="overflow-x-auto rounded-lg border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t.customer.name}</TableHead>
              <TableHead className="hidden md:table-cell">{t.customer.phone}</TableHead>
              <TableHead className="text-right">{t.dashboard.billCount}</TableHead>
              <TableHead className="text-right">{t.debtor.oldestDays}</TableHead>
              <TableHead className="text-right">{t.debtor.outstanding}</TableHead>
              <TableHead className="w-16 text-right">{t.actions}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {groups.length === 0 && (
              <TableRow>
                <TableCell colSpan={6} className="text-center text-muted-foreground">
                  {t.noData}
                </TableCell>
              </TableRow>
            )}
            {groups.map((g) => (
              <TableRow key={g.key}>
                <TableCell className="font-medium">{g.name}</TableCell>
                <TableCell className="hidden md:table-cell">{g.phone ?? "—"}</TableCell>
                <TableCell className="text-right">{g.billCount}</TableCell>
                <TableCell
                  className={`text-right ${
                    g.oldestDays > 60
                      ? "font-medium text-destructive"
                      : g.oldestDays > 30
                        ? "text-amber-600"
                        : ""
                  }`}
                >
                  {g.oldestDays}
                </TableCell>
                <TableCell className="text-right font-medium text-destructive">
                  {formatMoney(g.outstanding)}
                </TableCell>
                <TableCell className="text-right">
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    title={t.debtor.receivePayment}
                    onClick={() => setViewing(g)}
                  >
                    <HandCoins className="size-4" />
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      {/* ບິນຄ້າງຊຳລະຂອງລູກໜີ້ */}
      <Dialog open={!!viewing} onOpenChange={(o) => !o && setViewing(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {t.debtor.title} — {viewing?.name}
            </DialogTitle>
          </DialogHeader>
          {viewing && (
            <div className="space-y-2">
              {viewing.sales.map((s) => {
                const out = Number(s.total) - Number(s.paidAmount);
                return (
                  <div
                    key={s.id}
                    className="flex items-center justify-between gap-2 rounded-lg border p-2.5"
                  >
                    <div>
                      <div className="font-mono text-xs">{s.code}</div>
                      <div className="text-xs text-muted-foreground">
                        {format(new Date(s.createdAt), "dd/MM/yyyy")} —{" "}
                        {t.sale.grandTotal} {formatMoney(s.total)} ₭
                      </div>
                      <Badge
                        variant={s.paymentStatus === "PARTIAL" ? "warning" : "destructive"}
                        className="mt-1"
                      >
                        {s.paymentStatus === "PARTIAL" ? t.sale.partial : t.sale.unpaid}
                      </Badge>
                    </div>
                    <div className="text-right">
                      <div className="font-medium text-destructive">
                        {formatMoney(out)} ₭
                      </div>
                      <Button size="sm" className="mt-1" onClick={() => openPay(s)}>
                        <HandCoins className="size-4" />
                        {t.debtor.receivePayment}
                      </Button>
                    </div>
                  </div>
                );
              })}
              <div className="text-right font-bold">
                {t.total}: {formatMoney(viewing.outstanding)} ₭
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* ຮັບຊຳລະ */}
      <Dialog open={!!paying} onOpenChange={(o) => !o && setPaying(null)}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>
              {t.debtor.receivePayment} — {paying?.code}
            </DialogTitle>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              submitPay();
            }}
            className="space-y-3"
          >
            <div className="rounded-lg bg-muted p-3 text-sm">
              <div className="flex justify-between">
                <span className="text-muted-foreground">{t.debtor.outstanding}</span>
                <span className="font-medium text-destructive">
                  {formatMoney(outstanding)} ₭
                </span>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1.5">
                <Label>{t.sale.payment}</Label>
                <Select
                  value={method}
                  onValueChange={(v) => setMethod(v as "CASH" | "TRANSFER")}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="CASH">{t.sale.cash}</SelectItem>
                    <SelectItem value="TRANSFER">{t.sale.transfer}</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>ສະກຸນເງິນ</Label>
                <Select
                  value={currency}
                  onValueChange={(v) => setCurrency(v as CurrencyCode)}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {CURRENCIES.map((c) => (
                      <SelectItem key={c.code} value={c.code}>
                        {c.label} ({c.symbol})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>{t.sale.received}</Label>
              <Input
                type="number"
                min={0}
                step="any"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                required
                autoFocus
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setPaying(null)}>
                {t.cancel}
              </Button>
              <Button type="submit" disabled={pending || !Number(amount)}>
                {t.confirm}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
