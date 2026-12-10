"use client";

import { useMemo, useState, useTransition } from "react";
import { Check, ChevronsUpDown, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList, CommandSeparator } from "@/components/ui/command";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { formatMoney } from "@/core/currency";
import { useT } from "@/core/i18n/client";
import { matchCustomer, quickCustomerPrefill } from "@one/domain/master/customer-search";
import type { Tier } from "@one/domain/sales/pricing";
import type { QuickCustomerInput, QuickCustomerResult } from "@one/domain/retail/customers";

/** ລູກຄ້າໃນຊ່ອງເລືອກ (POS / ໃບສະເໜີລາຄາ) */
export type CustomerOption = {
  id: string;
  name: string;
  phone: string | null;
  address: string | null;
  priceTier: Tier;
  /** ວົງເງິນ (0 = ຈ່າຍສົດ) ແລະໜີ້ຄ້າງລວມທຸກ channel */
  creditLimit?: string;
  outstanding?: number;
};

/** ຄ່າຂອງ "ລູກຄ້າທົ່ວໄປ" (ບໍ່ຢູ່ໃນລະບົບ) */
export const WALK_IN = "__walkin__";

const MAX_SHOWN = 50;

/** ຂໍ້ມູນສັ້ນໃຕ້ຊື່: ເບີ · ລະດັບລາຄາ · ວົງເງິນທີ່ເຫຼືອ / ໜີ້ຄ້າງ */
function CustomerMeta({ c, projectAsRetail = true }: { c: CustomerOption; projectAsRetail?: boolean }) {
  const t = useT();
  const p = t.posCustomer;
  const limit = Number(c.creditLimit ?? 0);
  const owed = c.outstanding ?? 0;
  const parts: string[] = [];
  if (c.phone) parts.push(c.phone);
  if (c.priceTier === "PROJECT" && projectAsRetail) parts.push(p.projectRetail);
  else if (c.priceTier !== "RETAIL") parts.push(t.tier[c.priceTier]);
  if (limit > 0) parts.push(p.creditLeft.replace("{n}", formatMoney(Math.max(limit - owed, 0))));
  if (owed > 0) parts.push(p.owed.replace("{n}", formatMoney(owed)));
  return parts.length ? <div className="truncate text-xs text-muted-foreground">{parts.join(" · ")}</div> : null;
}

/**
 * ເລືອກລູກຄ້າໃນ POS: ຄົ້ນຊື່ / ເບີໂທ + ເພີ່ມລູກຄ້າໃໝ່ (ລາຄາຍ່ອຍ, ຈ່າຍສົດ).
 * ເບີຊ້ຳ → server ສົ່ງຄົນເດີມກັບມາ ແລ້ວເລືອກໃຫ້
 */
export function CustomerPicker({
  customers,
  value,
  onSelect,
  onCreate,
  onCreated,
  projectAsRetail = true,
}: {
  customers: CustomerOption[];
  value: string;
  onSelect: (id: string) => void;
  /** ລູກຄ້າໃໝ່ (ຫຼືຄົນເດີມທີ່ເບີກົງກັນ) — ໃຫ້ POS ເພີ່ມເຂົ້າລາຍການ */
  onCreated?: (c: CustomerOption) => void;
  /** ສ້າງລູກຄ້າໃໝ່ (POS: addPosCustomer). ບໍ່ໃສ່ = ບໍ່ມີປຸ່ມເພີ່ມ (ຂາຍສົ່ງຕັ້ງລະດັບ/ວົງເງິນໃນແອັບຂໍ້ມູນຫຼັກ) */
  onCreate?: (input: QuickCustomerInput) => Promise<QuickCustomerResult>;
  /** POS: ລູກຄ້າໂຄງການໃຊ້ລາຄາຍ່ອຍ. ຂາຍສົ່ງ: ສະແດງ "ໂຄງການ" ຕາມຈິງ */
  projectAsRetail?: boolean;
}) {
  const t = useT();
  const p = t.posCustomer;
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [form, setForm] = useState<{ name: string; phone: string; address: string } | null>(null);
  const [pending, startTransition] = useTransition();

  const selected = customers.find((c) => c.id === value);
  const matches = useMemo(() => customers.filter((c) => matchCustomer(query, c)), [customers, query]);
  const shown = matches.slice(0, MAX_SHOWN);

  function choose(id: string) {
    onSelect(id);
    setOpen(false);
    setQuery("");
  }

  function startAdd() {
    setForm({ ...quickCustomerPrefill(query), address: "" });
  }

  function save() {
    if (!form) return;
    startTransition(async () => {
      if (!onCreate) return;
      const r = await onCreate({ name: form.name.trim(), phone: form.phone.trim() || undefined, address: form.address.trim() || undefined });
      if (!r.ok) return void toast.error(r.error);
      const c: CustomerOption = { ...r.customer };
      onCreated?.(c);
      toast[r.created ? "success" : "info"]((r.created ? p.created : p.existing).replace("{name}", c.name));
      setForm(null);
      choose(c.id);
    });
  }

  return (
    <Popover
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (!o) setForm(null);
      }}
    >
      <PopoverTrigger asChild>
        <Button type="button" variant="outline" role="combobox" aria-expanded={open} className="h-auto min-h-9 w-full justify-between py-1.5 font-normal">
          <span className="min-w-0 text-left">
            <span className="block truncate">{selected ? selected.name : t.customer.walkIn}</span>
            {selected && <CustomerMeta c={selected} projectAsRetail={projectAsRetail} />}
          </span>
          <ChevronsUpDown className="size-4 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[--radix-popover-trigger-width] min-w-72 p-0" align="start">
        {form ? (
          <form
            className="space-y-2 p-3"
            onSubmit={(e) => {
              e.preventDefault();
              save();
            }}
          >
            <div className="text-sm font-medium">{p.newTitle}</div>
            <p className="text-xs text-muted-foreground">{p.newHint}</p>
            <div className="space-y-1">
              <Label htmlFor="qc-name">{t.customer.name}</Label>
              <Input id="qc-name" autoFocus={!form.name} required maxLength={120} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="qc-phone">{t.customer.phone}</Label>
              <Input id="qc-phone" inputMode="tel" maxLength={30} value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="qc-address">{t.customer.address}</Label>
              <Input id="qc-address" maxLength={300} value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <Button type="button" variant="outline" size="sm" onClick={() => setForm(null)}>
                {t.cancel}
              </Button>
              <Button type="submit" size="sm" disabled={pending || !form.name.trim()}>
                {p.save}
              </Button>
            </div>
          </form>
        ) : (
          <Command shouldFilter={false}>
            <CommandInput placeholder={p.search} value={query} onValueChange={setQuery} />
            <CommandList>
              <CommandEmpty>{p.none}</CommandEmpty>
              <CommandGroup>
                {!query.trim() && (
                  <CommandItem value={WALK_IN} onSelect={() => choose(WALK_IN)}>
                    <Check className={`size-4 ${value === WALK_IN ? "opacity-100" : "opacity-0"}`} />
                    {t.customer.walkIn}
                  </CommandItem>
                )}
                {shown.map((c) => (
                  <CommandItem key={c.id} value={c.id} onSelect={() => choose(c.id)}>
                    <Check className={`size-4 shrink-0 ${value === c.id ? "opacity-100" : "opacity-0"}`} />
                    <div className="min-w-0 flex-1">
                      <div className="truncate">{c.name}</div>
                      <CustomerMeta c={c} projectAsRetail={projectAsRetail} />
                    </div>
                  </CommandItem>
                ))}
                {matches.length > MAX_SHOWN && (
                  <div className="px-2 py-1.5 text-xs text-muted-foreground">{p.more.replace("{n}", String(MAX_SHOWN))}</div>
                )}
              </CommandGroup>
            </CommandList>
            {onCreate && (
              <>
                <CommandSeparator />
                <div className="p-1">
                  <Button type="button" variant="ghost" className="w-full justify-start" onClick={startAdd}>
                    <UserPlus className="size-4" />
                    {query.trim() ? p.addNamed.replace("{q}", query.trim()) : p.add}
                  </Button>
                </div>
              </>
            )}
          </Command>
        )}
      </PopoverContent>
    </Popover>
  );
}
