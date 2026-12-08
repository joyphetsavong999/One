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
import { saveExpense, deleteExpense, type ExpenseInput } from "@/modules/accounting/actions/expenses";
import { enterAdvance } from "@/core/enter-advance";
import { formatMoney } from "@/core/currency";
import { useT } from "@/core/i18n/client";

type ExpenseRow = {
  id: string;
  date: string;
  category: string;
  amount: string;
  note: string | null;
  user: { name: string };
};

type FormState = {
  id?: string;
  date: string;
  category: string;
  amount: string;
  note: string;
};

function emptyForm(defaultCategory: string): FormState {
  return {
    date: format(new Date(), "yyyy-MM-dd"),
    category: defaultCategory,
    amount: "",
    note: "",
  };
}

export function ExpensesClient({ expenses }: { expenses: ExpenseRow[] }) {
  const t = useT();
  const [form, setForm] = useState<FormState>(emptyForm(t.expense.categories[0]));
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
            setForm(emptyForm(t.expense.categories[0]));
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
                <TableCell>{e.category}</TableCell>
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
                        category: e.category,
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
                  value={form.category}
                  onValueChange={(v) => setForm({ ...form, category: v })}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {t.expense.categories.map((c) => (
                      <SelectItem key={c} value={c}>
                        {c}
                      </SelectItem>
                    ))}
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
              {t.deleteConfirm} — {deleting?.category} {deleting && formatMoney(deleting.amount)} ₭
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
