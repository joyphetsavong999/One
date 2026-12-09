"use client";

import { useMemo, useState, useTransition } from "react";
import { format } from "date-fns";
import { Pencil, Plus, Trash2 } from "lucide-react";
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
import { saveExpense, deleteExpense } from "@/modules/accounting/actions/expenses";
import type { ExpenseInput } from "@one/domain/accounting/schemas";
import { enterAdvance } from "@/core/enter-advance";
import { formatMoney } from "@/core/currency";
import { useT } from "@/core/i18n/client";

type ExpenseRow = {
  id: string;
  date: string;
  category: string;
  accountId: string | null;
  method: "CASH" | "TRANSFER" | "OTHER";
  amount: string;
  note: string | null;
  user: { name: string };
};

type FormState = {
  id?: string;
  date: string;
  accountId: string;
  method: "CASH" | "TRANSFER";
  amount: string;
  note: string;
};

type AccountOption = { id: string; code: string; name: string };

function emptyForm(defaultAccount: string): FormState {
  return {
    date: format(new Date(), "yyyy-MM-dd"),
    accountId: defaultAccount,
    method: "CASH",
    amount: "",
    note: "",
  };
}

/** ຄ່າໃຊ້ຈ່າຍ: ເລືອກບັນຊີຄ່າໃຊ້ຈ່າຍຈາກຜັງບັນຊີ (ບໍ່ຂຶ້ນກັບພາສາ) + ຈ່າຍສົດ/ໂອນ → ລົງບັນຊີອັດຕະໂນມັດ */
export function ExpensesClient({ expenses, accounts }: { expenses: ExpenseRow[]; accounts: AccountOption[] }) {
  const t = useT();
  const defaultAccount = accounts.find((a) => a.code === "5399")?.id ?? accounts[0]?.id ?? "";
  const accountName = new Map(accounts.map((a) => [a.id, a.name]));
  const [form, setForm] = useState<FormState>(emptyForm(defaultAccount));
  const [dialogOpen, setDialogOpen] = useState(false);
  const [deleting, setDeleting] = useState<ExpenseRow | null>(null);
  const [pending, startTransition] = useTransition();

  // ລວມເດືອນນີ້
  const monthTotal = useMemo(() => {
    const prefix = format(new Date(), "yyyy-MM");
    return expenses
      .filter((e) => e.date.startsWith(prefix))
      .reduce((sum, e) => sum + Number(e.amount), 0);
  }, [expenses]);

  function submit() {
    const payload: ExpenseInput = { ...form, note: form.note || undefined };
    startTransition(async () => {
      const res = await saveExpense(payload);
      if (res.ok) {
        toast.success(t.saveSuccess);
        setDialogOpen(false);
      } else toast.error(res.error);
    });
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <div className="text-sm">
          {t.expense.totalExpense} ({format(new Date(), "MM/yyyy")}):{" "}
          <span className="font-bold">{formatMoney(monthTotal)} ₭</span>
        </div>
        <Button
          size="sm"
          className="ml-auto"
          onClick={() => {
            setForm(emptyForm(defaultAccount));
            setDialogOpen(true);
          }}
        >
          <Plus className="size-4" />
          {t.add}
        </Button>
      </div>

      <div className="overflow-x-auto rounded-lg border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t.date}</TableHead>
              <TableHead>{t.expense.category}</TableHead>
              <TableHead className="text-right">{t.expense.amount}</TableHead>
              <TableHead className="hidden md:table-cell">{t.note}</TableHead>
              <TableHead className="hidden md:table-cell">{t.user.name}</TableHead>
              <TableHead className="w-24 text-right">{t.actions}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {expenses.length === 0 && (
              <TableRow>
                <TableCell colSpan={6} className="text-center text-muted-foreground">
                  {t.noData}
                </TableCell>
              </TableRow>
            )}
            {expenses.map((e) => (
              <TableRow key={e.id}>
                <TableCell className="whitespace-nowrap">
                  {format(new Date(e.date), "dd/MM/yyyy")}
                </TableCell>
                <TableCell>{(e.accountId && accountName.get(e.accountId)) ?? e.category}</TableCell>
                <TableCell className="text-right">{formatMoney(e.amount)}</TableCell>
                <TableCell className="hidden text-muted-foreground md:table-cell">
                  {e.note ?? ""}
                </TableCell>
                <TableCell className="hidden md:table-cell">{e.user.name}</TableCell>
                <TableCell className="text-right">
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    onClick={() => {
                      setForm({
                        id: e.id,
                        date: format(new Date(e.date), "yyyy-MM-dd"),
                        accountId: e.accountId ?? defaultAccount,
                        method: e.method === "CASH" ? "CASH" : "TRANSFER",
                        amount: e.amount,
                        note: e.note ?? "",
                      });
                      setDialogOpen(true);
                    }}
                  >
                    <Pencil className="size-4" />
                  </Button>
                  <Button variant="ghost" size="icon-sm" onClick={() => setDeleting(e)}>
                    <Trash2 className="size-4 text-destructive" />
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>
              {form.id ? t.edit : t.add} — {t.expense.title}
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
                <Label>{t.date}</Label>
                <Input
                  type="date"
                  value={form.date}
                  onChange={(e) => setForm({ ...form, date: e.target.value })}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label>{t.expense.category}</Label>
                <Select
                  value={form.accountId}
                  onValueChange={(v) => setForm({ ...form, accountId: v })}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {accounts.map((a) => (
                      <SelectItem key={a.id} value={a.id}>
                        {a.code} · {a.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>{t.sale.payment}</Label>
                <Select
                  value={form.method}
                  onValueChange={(v) => setForm({ ...form, method: v as FormState["method"] })}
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
            </div>
            <div className="space-y-1.5">
              <Label>{t.expense.amount}</Label>
              <Input
                type="number"
                min={0}
                step="any"
                value={form.amount}
                onChange={(e) => setForm({ ...form, amount: e.target.value })}
                required
                autoFocus
              />
            </div>
            <div className="space-y-1.5">
              <Label>{t.note}</Label>
              <Input
                value={form.note}
                onChange={(e) => setForm({ ...form, note: e.target.value })}
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>
                {t.cancel}
              </Button>
              <Button type="submit" disabled={pending}>
                {t.save}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!deleting} onOpenChange={(o) => !o && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {t.deleteConfirm} — {deleting && ((deleting.accountId && accountName.get(deleting.accountId)) ?? deleting.category)} {deleting && formatMoney(deleting.amount)} ₭
            </AlertDialogTitle>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t.cancel}</AlertDialogCancel>
            <AlertDialogAction
              disabled={pending}
              onClick={() => {
                if (!deleting) return;
                startTransition(async () => {
                  const res = await deleteExpense(deleting.id);
                  if (res.ok) toast.success(t.saveSuccess);
                  else toast.error(res.error);
                  setDeleting(null);
                });
              }}
            >
              {t.delete}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
