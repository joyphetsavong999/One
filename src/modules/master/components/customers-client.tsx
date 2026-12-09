"use client";

import { useMemo, useState, useTransition } from "react";
import { Pencil, Plus, Search, Trash2 } from "lucide-react";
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
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { saveCustomer, deleteCustomer } from "@/modules/master/actions/customers";
import { enterAdvance } from "@/core/enter-advance";
import { formatMoney } from "@/core/currency";
import { useT } from "@/core/i18n/client";

type Tier = "RETAIL" | "WHOLESALE_CASH" | "WHOLESALE_CREDIT" | "PROJECT";
const TIERS: Tier[] = ["RETAIL", "WHOLESALE_CASH", "WHOLESALE_CREDIT", "PROJECT"];

type CustomerRow = {
  id: string;
  name: string;
  phone: string | null;
  address: string | null;
  taxId: string | null;
  creditLimit: string;
  priceTier: Tier;
  note: string | null;
};

type FormState = {
  id?: string;
  name: string;
  phone: string;
  address: string;
  taxId: string;
  creditLimit: string;
  priceTier: Tier;
  note: string;
};

const EMPTY: FormState = {
  name: "",
  phone: "",
  address: "",
  taxId: "",
  creditLimit: "0",
  priceTier: "RETAIL",
  note: "",
};

export function CustomersClient({
  customers,
  canDelete,
}: {
  customers: CustomerRow[];
  canDelete: boolean;
}) {
  const t = useT();
  const [query, setQuery] = useState("");
  const [form, setForm] = useState<FormState>(EMPTY);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [deleting, setDeleting] = useState<CustomerRow | null>(null);
  const [pending, startTransition] = useTransition();

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter(
      (c) => c.name.toLowerCase().includes(q) || c.phone?.includes(q)
    );
  }, [customers, query]);

  function submit() {
    startTransition(async () => {
      const res = await saveCustomer(form);
      if (res.ok) {
        toast.success(t.saveSuccess);
        setDialogOpen(false);
      } else toast.error(res.error);
    });
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <div className="relative max-w-sm flex-1">
          <Search className="absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            className="pl-8"
            placeholder={t.search}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <Button
          size="sm"
          className="ml-auto"
          onClick={() => {
            setForm(EMPTY);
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
              <TableHead>{t.customer.name}</TableHead>
              <TableHead>{t.customer.phone}</TableHead>
              <TableHead className="hidden md:table-cell">{t.tier.label}</TableHead>
              <TableHead className="hidden text-right md:table-cell">
                {t.customer.creditLimit}
              </TableHead>
              <TableHead className="w-24 text-right">{t.actions}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.length === 0 && (
              <TableRow>
                <TableCell colSpan={5} className="text-center text-muted-foreground">
                  {t.noData}
                </TableCell>
              </TableRow>
            )}
            {filtered.map((c) => (
              <TableRow key={c.id}>
                <TableCell className="font-medium">{c.name}</TableCell>
                <TableCell>{c.phone ?? "—"}</TableCell>
                <TableCell className="hidden md:table-cell">
                  <Badge variant={c.priceTier === "RETAIL" ? "outline" : "secondary"}>
                    {t.tier[c.priceTier]}
                  </Badge>
                </TableCell>
                <TableCell className="hidden text-right md:table-cell">
                  {formatMoney(c.creditLimit)}
                </TableCell>
                <TableCell className="text-right">
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    onClick={() => {
                      setForm({
                        id: c.id,
                        name: c.name,
                        phone: c.phone ?? "",
                        address: c.address ?? "",
                        taxId: c.taxId ?? "",
                        creditLimit: c.creditLimit,
                        priceTier: c.priceTier,
                        note: c.note ?? "",
                      });
                      setDialogOpen(true);
                    }}
                  >
                    <Pencil className="size-4" />
                  </Button>
                  {canDelete && (
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      onClick={() => setDeleting(c)}
                    >
                      <Trash2 className="size-4 text-destructive" />
                    </Button>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {form.id ? t.edit : t.add} — {t.customer.title}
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
            <div className="space-y-1.5">
              <Label>{t.customer.name}</Label>
              <Input
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                required
                autoFocus
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>{t.customer.phone}</Label>
                <Input
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label>{t.customer.creditLimit}</Label>
                <Input
                  type="number"
                  min={0}
                  step="any"
                  value={form.creditLimit}
                  onChange={(e) =>
                    setForm({ ...form, creditLimit: e.target.value })
                  }
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>{t.tier.label}</Label>
              <Select
                value={form.priceTier}
                onValueChange={(v) => setForm({ ...form, priceTier: v as Tier })}
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {TIERS.map((tier) => (
                    <SelectItem key={tier} value={tier}>
                      {t.tier[tier]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>{t.customer.address}</Label>
              <Textarea
                rows={2}
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>{t.customer.taxId}</Label>
                <Input
                  value={form.taxId}
                  onChange={(e) => setForm({ ...form, taxId: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label>{t.note}</Label>
                <Input
                  value={form.note}
                  onChange={(e) => setForm({ ...form, note: e.target.value })}
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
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
            <AlertDialogAction
              disabled={pending}
              onClick={() => {
                if (!deleting) return;
                startTransition(async () => {
                  const res = await deleteCustomer(deleting.id);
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
