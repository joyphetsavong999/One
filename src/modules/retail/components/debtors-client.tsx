"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { format } from "date-fns";
import { Search } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { CURRENCIES, formatMoney, formatQty, type CurrencyCode } from "@/core/currency";
import { useT } from "@/core/i18n/client";
import type { Serialized } from "@/core/db/serialize";
import type { RetailDebtor, RetailDebtors } from "@one/domain/retail/debtors";
import { allocateFifo } from "@one/domain/sales/allocate";
import { collectDebt, getRetailDebtor } from "@/modules/retail/actions/debtors";

type Rates = { THB: number; USD: number };

function Stat({ label, value, warn }: { label: string; value: string; warn?: boolean }) {
  return (
    <div className="rounded-lg border p-3">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className={`mt-1 text-lg font-semibold tabular-nums ${warn ? "text-amber-600" : ""}`}>{value}</div>
    </div>
  );
}

/** ໜ້າລູກໜີ້ໜ້າຮ້ານ: ລາຍຊື່ (ຄ້າງເກົ່າສຸດກ່ອນ) → ກົດເປີດລາຍລະອຽດ + ຮັບຊຳລະ */
export function DebtorsClient({ data, rates, canCollect }: { data: Serialized<RetailDebtors>; rates: Rates; canCollect: boolean }) {
  const t = useT();
  const d = t.rdebt;
  const [query, setQuery] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? data.debtors.filter((x) => x.name.toLowerCase().includes(q) || (x.phone ?? "").includes(q)) : data.debtors;
  }, [data.debtors, query]);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
        <Stat label={d.totalOutstanding} value={`${formatMoney(data.totals.outstanding)} ₭`} />
        <Stat label={d.debtorCount} value={String(data.totals.count)} />
        <Stat label={d.over60} value={`${formatMoney(data.totals.over60)} ₭`} warn={data.totals.over60 > 0} />
      </div>

      <div className="relative max-w-sm">
        <Search className="absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input className="pl-8" placeholder={d.search} aria-label={d.search} value={query} onChange={(e) => setQuery(e.target.value)} />
      </div>

      <Card>
        <CardContent className="overflow-x-auto p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{d.customer}</TableHead>
                <TableHead className="text-right">{d.bills}</TableHead>
                <TableHead className="text-right">{d.outstanding}</TableHead>
                <TableHead>{d.oldest}</TableHead>
                <TableHead>{d.aging}</TableHead>
                <TableHead className="text-right">{d.creditLeft}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.length === 0 && (
                <TableRow>
                  <TableCell colSpan={6} className="py-8 text-center text-muted-foreground">
                    {data.debtors.length === 0 ? d.empty : d.noMatch}
                  </TableCell>
                </TableRow>
              )}
              {rows.map((x) => (
                <TableRow key={x.customerId} className="cursor-pointer" onClick={() => setOpenId(x.customerId)}>
                  <TableCell>
                    <button type="button" className="text-left font-medium hover:underline" onClick={() => setOpenId(x.customerId)}>
                      {x.name}
                    </button>
                    {x.phone && <div className="text-xs text-muted-foreground">{x.phone}</div>}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{x.billCount}</TableCell>
                  <TableCell className="whitespace-nowrap text-right font-semibold tabular-nums">{formatMoney(x.outstanding)} ₭</TableCell>
                  <TableCell className="whitespace-nowrap">
                    <Badge variant={x.oldestDays > 60 ? "destructive" : x.oldestDays > 30 ? "warning" : "secondary"}>
                      {d.days.replace("{n}", String(x.oldestDays))}
                    </Badge>
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                    {x.aging.d31_60 > 0 && <div>{d.a31}: {formatMoney(x.aging.d31_60)}</div>}
                    {x.aging.d61 > 0 && <div className="text-destructive">{d.a61}: {formatMoney(x.aging.d61)}</div>}
                    {x.aging.d31_60 === 0 && x.aging.d61 === 0 && d.a0}
                  </TableCell>
                  <TableCell className={`whitespace-nowrap text-right tabular-nums ${x.creditLeft < 0 ? "text-destructive" : ""}`}>
                    {formatMoney(x.creditLeft)} / {formatMoney(x.creditLimit)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {openId && <DebtorDialog customerId={openId} rates={rates} canCollect={canCollect} onClose={() => setOpenId(null)} />}
    </div>
  );
}

/** ລາຍລະອຽດລູກຄ້າ + ຮັບຊຳລະ. Render ສະເພາະຕອນເປີດ (mount ໃໝ່ທຸກເທື່ອ) */
function DebtorDialog({ customerId, rates, canCollect, onClose }: { customerId: string; rates: Rates; canCollect: boolean; onClose: () => void }) {
  const t = useT();
  const d = t.rdebt;
  const router = useRouter();
  const [info, setInfo] = useState<Serialized<RetailDebtor> | null>(null);
  const [picked, setPicked] = useState<Set<string> | null>(null); // null = ທຸກບິນ
  const [method, setMethod] = useState<"CASH" | "TRANSFER">("CASH");
  const [currency, setCurrency] = useState<CurrencyCode>("LAK");
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [pending, start] = useTransition();

  useEffect(() => {
    start(async () => {
      try {
        const r = await getRetailDebtor(customerId);
        if (!r) toast.error(d.noMatch);
        setInfo(r);
      } catch {
        toast.error(t.errorTitle);
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- ໂຫຼດເທື່ອດຽວຕອນເປີດ
  }, []);

  const bills = info?.bills ?? [];
  const chosen = bills.filter((b) => !picked || picked.has(b.id));
  const chosenOwed = chosen.reduce((s, b) => s + b.outstanding, 0);
  const rate = currency === "LAK" ? 1 : rates[currency];
  const amountLak = Number(amount || 0) * rate;
  const plan = allocateFifo(
    chosen.map((b) => ({ saleId: b.id, createdAt: b.createdAt, outstanding: b.outstanding })),
    amountLak
  );
  const transferOver = method === "TRANSFER" && plan.change > 0.005;
  const codeOf = (id: string) => bills.find((b) => b.id === id)?.code ?? id;

  const toggle = (id: string, on: boolean) => {
    const next = new Set(picked ?? bills.map((b) => b.id));
    if (on) next.add(id);
    else next.delete(id);
    setPicked(next.size === bills.length ? null : next);
  };

  function submit() {
    if (chosen.length === 0) return toast.error(d.selectBill);
    if (!rate) return toast.error(d.noRate);
    if (transferOver) return toast.error(d.transferOver);
    start(async () => {
      const r = await collectDebt(customerId, {
        method,
        currency,
        amountReceived: amount,
        note: note.trim() || undefined,
        saleIds: picked ? [...picked] : undefined,
      });
      if (!r.ok) return void toast.error(r.error);
      toast.success(
        `${d.done}: ${r.allocations.map((a) => `${a.code} ${formatMoney(a.amount)}`).join(", ")}` +
          (r.changeLak > 0 ? ` · ${d.change} ${formatMoney(r.changeLak)} ₭` : ""),
        { duration: 8000 }
      );
      router.refresh();
      onClose();
    });
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{info?.customer.name ?? t.loading}</DialogTitle>
        </DialogHeader>
        {info && (
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">
              {[info.customer.phone, info.customer.address].filter(Boolean).join(" · ")}
              {info.customer.phone || info.customer.address ? " · " : ""}
              {d.creditLeft} {formatMoney(info.creditLeft)} / {formatMoney(info.customer.creditLimit)} ₭
            </p>

            {/* ບິນທີ່ຄ້າງ — ເລືອກບິນທີ່ຈະຕັດ (ຄ່າເລີ່ມຕົ້ນ ທຸກບິນ) */}
            <section className="space-y-2">
              <h3 className="text-sm font-medium">
                {d.openBills} ({bills.length})
              </h3>
              <ul className="space-y-1.5">
                {bills.map((b) => (
                  <li key={b.id} className="flex items-start gap-3 rounded-md border p-2 text-sm">
                    {canCollect && (
                      <Checkbox
                        className="mt-0.5"
                        aria-label={b.code}
                        checked={!picked || picked.has(b.id)}
                        onCheckedChange={(v) => toggle(b.id, v === true)}
                      />
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="font-mono text-xs">
                        {b.code} · {format(new Date(b.createdAt), "dd/MM/yyyy")}
                      </div>
                      <div className="truncate text-xs text-muted-foreground">
                        {b.items.map((i) => `${i.product.name} ×${formatQty(i.qty)}`).join(", ")}
                      </div>
                    </div>
                    <div className="whitespace-nowrap text-right tabular-nums">
                      <div className="font-semibold">{formatMoney(b.outstanding)}</div>
                      {Number(b.paidAmount) > 0 && (
                        <div className="text-xs text-muted-foreground">
                          {d.paid} {formatMoney(b.paidAmount)} / {formatMoney(b.total)}
                        </div>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            </section>

            {/* ຮັບຊຳລະ */}
            {canCollect ? (
              <section className="space-y-3 rounded-lg bg-muted p-3">
                <div className="flex flex-wrap gap-2">
                  {(["CASH", "TRANSFER"] as const).map((m) => (
                    <Button key={m} type="button" size="sm" variant={method === m ? "default" : "outline"} aria-pressed={method === m} onClick={() => setMethod(m)}>
                      {m === "CASH" ? d.cash : d.transfer}
                    </Button>
                  ))}
                  <span className="mx-1 w-px bg-border" />
                  {CURRENCIES.map((c) => (
                    <Button key={c.code} type="button" size="sm" variant={currency === c.code ? "default" : "outline"} aria-pressed={currency === c.code} onClick={() => setCurrency(c.code)}>
                      {c.code}
                    </Button>
                  ))}
                </div>
                {method === "CASH" && <p className="text-xs text-muted-foreground">{d.cashNeedsShift}</p>}
                <div className="flex flex-wrap items-end gap-2">
                  <div className="space-y-1">
                    <Label htmlFor="debt-amount">
                      {d.amount} ({currency})
                    </Label>
                    <Input
                      id="debt-amount"
                      inputMode="decimal"
                      className="w-44"
                      value={amount}
                      onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ""))}
                    />
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={!rate || chosenOwed <= 0}
                    onClick={() => setAmount(String(Math.ceil((chosenOwed / rate) * 100) / 100))}
                  >
                    {d.payAll} {formatMoney(chosenOwed)} ₭
                  </Button>
                  <Input aria-label={d.note} placeholder={d.note} className="min-w-40 flex-1" maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} />
                </div>

                {/* ຕົວຢ່າງການຕັດໜີ້ (ສູດດຽວກັບ server) */}
                {amountLak > 0 && (
                  <div className="space-y-1 text-sm">
                    <div className="font-medium">{d.preview}</div>
                    {plan.allocations.map((a) => (
                      <div key={a.saleId} className="flex justify-between gap-3">
                        <span className="font-mono text-xs">{codeOf(a.saleId)}</span>
                        <span className="tabular-nums">{formatMoney(a.amount)} ₭</span>
                      </div>
                    ))}
                    <div className="flex justify-between gap-3 border-t pt-1">
                      <span>{d.remaining}</span>
                      <span className="tabular-nums">{formatMoney(Math.max(chosenOwed - plan.applied, 0))} ₭</span>
                    </div>
                    {plan.change > 0 && (
                      <div className={`flex justify-between gap-3 font-semibold ${transferOver ? "text-destructive" : ""}`}>
                        <span>{transferOver ? d.transferOver : d.change}</span>
                        <span className="tabular-nums">{formatMoney(plan.change)} ₭</span>
                      </div>
                    )}
                  </div>
                )}
                <div className="flex justify-end gap-2">
                  <Button variant="outline" onClick={onClose}>
                    {t.cancel}
                  </Button>
                  <Button disabled={pending || amountLak <= 0 || chosen.length === 0 || transferOver} onClick={submit}>
                    {d.receive}
                  </Button>
                </div>
              </section>
            ) : (
              <p className="text-sm text-muted-foreground">{d.viewOnly}</p>
            )}

            {/* ປະຫວັດຊຳລະ */}
            <section className="space-y-1">
              <h3 className="text-sm font-medium">{d.history}</h3>
              {info.payments.length === 0 && <p className="text-sm text-muted-foreground">{d.noHistory}</p>}
              <ul className="divide-y text-sm">
                {info.payments.map((p) => (
                  <li key={p.id} className="flex justify-between gap-3 py-1.5">
                    <span className="min-w-0">
                      <span className="whitespace-nowrap">{format(new Date(p.paidAt), "dd/MM HH:mm")}</span>{" "}
                      <span className="font-mono text-xs">{p.sale.code}</span>{" "}
                      <span className="text-xs text-muted-foreground">
                        {p.method === "CASH" ? d.cash : d.transfer} · {d.by} {p.user.name}
                      </span>
                    </span>
                    <span className={`whitespace-nowrap tabular-nums ${Number(p.amount) < 0 ? "text-destructive" : ""}`}>
                      {formatMoney(p.amount)} ₭
                      {p.currency !== "LAK" && p.amountForeign && ` (${formatMoney(p.amountForeign)} ${p.currency})`}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
