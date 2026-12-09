"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { format } from "date-fns";
import { Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatMoney } from "@/core/currency";
import { useT } from "@/core/i18n/client";
import {
  closePeriod,
  createManualEntry,
  paySupplier,
  postOpeningBalance,
  reopenPeriod,
  saveAccount,
} from "@/modules/accounting/actions/ledger";

type AccountOption = { id: string; code: string; name: string; type: string; parentId: string | null; isSystem: boolean; isActive: boolean };

const num = (v: string) => v.replace(/[^\d.]/g, "");
const selectCls = "h-10 w-full rounded-md border bg-background px-2 text-sm";

/** ບັນທຶກລາຍການເອງ (Dr = Cr) */
export function ManualEntryForm({ accounts }: { accounts: AccountOption[] }) {
  const t = useT();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [date, setDate] = useState(() => format(new Date(), "yyyy-MM-dd"));
  const [memo, setMemo] = useState("");
  const [lines, setLines] = useState([
    { accountId: "", debit: "", credit: "" },
    { accountId: "", debit: "", credit: "" },
  ]);
  const [pending, startTransition] = useTransition();
  const dr = lines.reduce((s, l) => s + Number(l.debit || 0), 0);
  const cr = lines.reduce((s, l) => s + Number(l.credit || 0), 0);
  const balanced = Math.round(dr * 100) === Math.round(cr * 100) && dr > 0;
  const usable = accounts.filter((a) => a.isActive && a.parentId);

  return (
    <>
      <Button size="sm" onClick={() => setOpen(true)}>
        <Plus className="size-4" />
        {t.acc.newEntry}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{t.acc.newEntry}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-[10rem_1fr]">
              <div className="space-y-1.5">
                <Label htmlFor="je-date">{t.date}</Label>
                <Input id="je-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="je-memo">{t.acc.memo}</Label>
                <Input id="je-memo" value={memo} onChange={(e) => setMemo(e.target.value)} />
              </div>
            </div>
            {lines.map((l, i) => (
              <div key={i} className="grid grid-cols-[1fr_7rem_7rem_2.5rem] items-end gap-2">
                <select
                  aria-label={t.acc.account}
                  className={selectCls}
                  value={l.accountId}
                  onChange={(e) => setLines(lines.map((x, j) => (j === i ? { ...x, accountId: e.target.value } : x)))}
                >
                  <option value="">{t.acc.account}…</option>
                  {usable.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.code} · {a.name}
                    </option>
                  ))}
                </select>
                <Input
                  aria-label={t.acc.debit}
                  placeholder={t.acc.debit}
                  inputMode="decimal"
                  value={l.debit}
                  onChange={(e) => setLines(lines.map((x, j) => (j === i ? { ...x, debit: num(e.target.value), credit: "" } : x)))}
                />
                <Input
                  aria-label={t.acc.credit}
                  placeholder={t.acc.credit}
                  inputMode="decimal"
                  value={l.credit}
                  onChange={(e) => setLines(lines.map((x, j) => (j === i ? { ...x, credit: num(e.target.value), debit: "" } : x)))}
                />
                <Button variant="ghost" size="icon" aria-label={t.delete} onClick={() => setLines(lines.filter((_, j) => j !== i))}>
                  <Trash2 className="size-4" />
                </Button>
              </div>
            ))}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Button variant="outline" size="sm" onClick={() => setLines([...lines, { accountId: "", debit: "", credit: "" }])}>
                <Plus className="size-4" />
                {t.acc.addLine}
              </Button>
              <span className={balanced ? "text-sm" : "text-sm text-destructive"}>
                {t.acc.totals}: Dr {formatMoney(dr)} · Cr {formatMoney(cr)} {!balanced && `— ${t.acc.unbalanced}`}
              </span>
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setOpen(false)}>
                {t.cancel}
              </Button>
              <Button
                disabled={pending || !balanced || !memo.trim()}
                onClick={() =>
                  startTransition(async () => {
                    const res = await createManualEntry({
                      date,
                      memo,
                      lines: lines.filter((l) => l.accountId).map((l) => ({ accountId: l.accountId, debit: l.debit || 0, credit: l.credit || 0 })),
                    });
                    if (res.ok) {
                      toast.success(`${t.saveSuccess} ${res.code ?? ""}`);
                      setOpen(false);
                      router.refresh();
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
    </>
  );
}

/** ລົງຍອດຍົກມາ (ຄັ້ງດຽວ) */
export function OpeningBalanceForm() {
  const t = useT();
  const router = useRouter();
  const [v, setV] = useState({ date: format(new Date(), "yyyy-MM-dd"), cash: "", bank: "", ap: "" });
  const [pending, startTransition] = useTransition();
  return (
    <form
      className="space-y-3 rounded-xl border border-dashed p-4"
      onSubmit={(e) => {
        e.preventDefault();
        startTransition(async () => {
          const res = await postOpeningBalance({ date: v.date, cash: v.cash || 0, bank: v.bank || 0, ap: v.ap || 0 });
          if (res.ok) {
            toast.success(t.saveSuccess);
            router.refresh();
          } else toast.error(res.error);
        });
      }}
    >
      <h2 className="font-semibold">{t.acc.opening}</h2>
      <p className="text-xs text-muted-foreground">{t.acc.openingHint}</p>
      <div className="grid gap-3 sm:grid-cols-4">
        <div className="space-y-1.5">
          <Label htmlFor="ob-date">{t.date}</Label>
          <Input id="ob-date" type="date" value={v.date} onChange={(e) => setV({ ...v, date: e.target.value })} />
        </div>
        {(["cash", "bank", "ap"] as const).map((k) => (
          <div key={k} className="space-y-1.5">
            <Label htmlFor={`ob-${k}`}>{t.acc[k]}</Label>
            <Input id={`ob-${k}`} inputMode="decimal" value={v[k]} onChange={(e) => setV({ ...v, [k]: num(e.target.value) })} />
          </div>
        ))}
      </div>
      <Button type="submit" disabled={pending}>
        {t.acc.opening}
      </Button>
    </form>
  );
}

/** ເພີ່ມ / ແກ້ໄຂບັນຊີ */
export function AccountForm({ accounts, editing, onDone }: { accounts: AccountOption[]; editing?: AccountOption; onDone?: () => void }) {
  const t = useT();
  const router = useRouter();
  const [v, setV] = useState({
    code: editing?.code ?? "",
    name: editing?.name ?? "",
    type: (editing?.type ?? "EXPENSE") as "ASSET" | "LIABILITY" | "EQUITY" | "REVENUE" | "EXPENSE",
    parentId: editing?.parentId ?? "",
  });
  const [pending, startTransition] = useTransition();
  const locked = editing?.isSystem;
  const parents = accounts.filter((a) => !a.parentId && a.type === v.type);
  return (
    <form
      className="grid gap-3 sm:grid-cols-[7rem_1fr_9rem_12rem_auto] sm:items-end"
      onSubmit={(e) => {
        e.preventDefault();
        startTransition(async () => {
          const res = await saveAccount({ id: editing?.id, ...v, parentId: v.parentId || null });
          if (res.ok) {
            toast.success(t.saveSuccess);
            if (!editing) setV({ ...v, code: "", name: "" });
            onDone?.();
            router.refresh();
          } else toast.error(res.error);
        });
      }}
    >
      <div className="space-y-1.5">
        <Label htmlFor={`ac-code-${editing?.id ?? "new"}`}>{t.acc.code}</Label>
        <Input id={`ac-code-${editing?.id ?? "new"}`} disabled={locked} value={v.code} onChange={(e) => setV({ ...v, code: e.target.value.replace(/\D/g, "") })} />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor={`ac-name-${editing?.id ?? "new"}`}>{t.acc.name}</Label>
        <Input id={`ac-name-${editing?.id ?? "new"}`} value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor={`ac-type-${editing?.id ?? "new"}`}>{t.acc.type}</Label>
        <select
          id={`ac-type-${editing?.id ?? "new"}`}
          disabled={locked}
          className={selectCls}
          value={v.type}
          onChange={(e) => setV({ ...v, type: e.target.value as typeof v.type, parentId: "" })}
        >
          {(["ASSET", "LIABILITY", "EQUITY", "REVENUE", "EXPENSE"] as const).map((ty) => (
            <option key={ty} value={ty}>
              {t.acc[ty]}
            </option>
          ))}
        </select>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor={`ac-parent-${editing?.id ?? "new"}`}>{t.acc.parent}</Label>
        <select
          id={`ac-parent-${editing?.id ?? "new"}`}
          disabled={locked}
          className={selectCls}
          value={v.parentId}
          onChange={(e) => setV({ ...v, parentId: e.target.value })}
        >
          <option value="">{t.acc.none}</option>
          {parents.map((p) => (
            <option key={p.id} value={p.id}>
              {p.code} · {p.name}
            </option>
          ))}
        </select>
      </div>
      <Button type="submit" disabled={pending || !v.code || !v.name.trim()}>
        {editing ? t.save : t.add}
      </Button>
    </form>
  );
}

/** ຈ່າຍເງິນຜູ້ສະໜອງ */
export function PaySupplierButton({ supplierId, supplierName, owed }: { supplierId: string; supplierName: string; owed: number }) {
  const t = useT();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState(owed > 0 ? String(owed) : "");
  const [method, setMethod] = useState<"CASH" | "TRANSFER">("TRANSFER");
  const [note, setNote] = useState("");
  const [pending, startTransition] = useTransition();
  return (
    <>
      <Button size="sm" variant="outline" onClick={() => setOpen(true)}>
        {t.acc.pay}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {t.acc.payTitle} — {supplierName}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <p className="text-sm">
              {t.acc.owed}: <span className="font-semibold">{formatMoney(owed)} ₭</span>
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="pay-amt">{t.expense.amount}</Label>
                <Input id="pay-amt" inputMode="decimal" value={amount} onChange={(e) => setAmount(num(e.target.value))} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="pay-method">{t.sale.payment}</Label>
                <select id="pay-method" className={selectCls} value={method} onChange={(e) => setMethod(e.target.value as "CASH" | "TRANSFER")}>
                  <option value="TRANSFER">{t.sale.transfer}</option>
                  <option value="CASH">{t.sale.cash}</option>
                </select>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pay-note">{t.note}</Label>
              <Input id="pay-note" value={note} onChange={(e) => setNote(e.target.value)} />
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setOpen(false)}>
                {t.cancel}
              </Button>
              <Button
                disabled={pending || !(Number(amount) > 0)}
                onClick={() =>
                  startTransition(async () => {
                    const res = await paySupplier({ supplierId, method, amount, note });
                    if (res.ok) {
                      toast.success(`${t.saveSuccess} ${res.code ?? ""}`);
                      setOpen(false);
                      router.refresh();
                    } else toast.error(res.error);
                  })
                }
              >
                {t.acc.pay}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

/** ປຸ່ມ ປິດ / ເປີດງວດ */
export function PeriodButton({ year, month, closed }: { year: number; month: number; closed: boolean }) {
  const t = useT();
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const label = `${String(month).padStart(2, "0")}/${year}`;
  return (
    <div className="flex items-center gap-2">
      <Badge variant={closed ? "secondary" : "outline"}>{closed ? t.acc.CLOSED : t.acc.OPEN}</Badge>
      <Button
        size="sm"
        variant={closed ? "outline" : "default"}
        disabled={pending}
        onClick={() =>
          startTransition(async () => {
            if (!closed && !window.confirm(t.acc.closeConfirm.replace("{period}", label))) return;
            const res = closed ? await reopenPeriod({ year, month }) : await closePeriod({ year, month });
            if (res.ok) {
              toast.success(t.saveSuccess);
              router.refresh();
            } else toast.error(res.error);
          })
        }
      >
        {closed ? t.acc.reopen : t.acc.close}
      </Button>
    </div>
  );
}
