"use client";

import { useState } from "react";
import { Check, ChevronsUpDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { formatQty } from "@/core/currency";
import { useT } from "@/core/i18n/client";

export type PickerProduct = {
  id: string;
  sku: string;
  barcode: string | null;
  name: string;
  baseUnitId: string;
  baseUnit: { name: string };
  units: {
    unitId: string;
    factor: string;
    sellPrice: string;
    barcode: string | null;
    unit: { name: string };
  }[];
  /** ມີສະເພາະໜ້າທີ່ຕ້ອງໃຊ້ຕົ້ນທຶນ (ໃບຮັບເຄື່ອງ) — ໜ້າຂາຍບໍ່ສົ່ງມາ */
  costPrice?: string;
  sellPrice: string;
  stockQty: string;
};

/** ເລືອກສິນຄ້າແບບຄົ້ນຫາ (ຊື່ / SKU / ບາໂຄດ) */
export function ProductPicker({
  products,
  value,
  onSelect,
  placeholder,
}: {
  products: PickerProduct[];
  value: string; // productId
  onSelect: (product: PickerProduct) => void;
  placeholder?: string;
}) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const selected = products.find((p) => p.id === value);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          role="combobox"
          aria-expanded={open}
          className="w-full justify-between font-normal"
        >
          <span className="truncate">
            {selected ? selected.name : (placeholder ?? t.search)}
          </span>
          <ChevronsUpDown className="size-4 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[--radix-popover-trigger-width] min-w-64 p-0" align="start">
        <Command
          filter={(itemValue, search) =>
            itemValue.toLowerCase().includes(search.toLowerCase()) ? 1 : 0
          }
        >
          <CommandInput placeholder={t.search} />
          <CommandList>
            <CommandEmpty>{t.noData}</CommandEmpty>
            <CommandGroup>
              {products.map((p) => (
                <CommandItem
                  key={p.id}
                  value={`${p.name} ${p.sku} ${p.barcode ?? ""}`}
                  onSelect={() => {
                    onSelect(p);
                    setOpen(false);
                  }}
                >
                  <Check
                    className={cn(
                      "size-4",
                      p.id === value ? "opacity-100" : "opacity-0"
                    )}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="truncate">{p.name}</div>
                    <div className="text-xs text-muted-foreground">{p.sku}</div>
                  </div>
                  <div
                    className={cn(
                      "shrink-0 text-xs tabular-nums",
                      Number(p.stockQty) <= 0
                        ? "font-medium text-destructive"
                        : "text-muted-foreground"
                    )}
                  >
                    {t.stock.balance} {formatQty(p.stockQty)} {p.baseUnit.name}
                  </div>
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
