"use client";

import { useRef, useState, useTransition } from "react";
import { ArrowLeft, Package, ScanBarcode, Search } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { formatMoney, formatQty } from "@/core/currency";
import { useT } from "@/core/i18n/client";
import type { Dict } from "@/core/i18n/lo";
import type { PriceCheckCategory, PriceCheckItem, PriceCheckResult } from "@one/domain/retail/price-check";
import { RETAIL_TIERS } from "@one/domain/sales/pricing";
import { priceCheck } from "@/modules/retail/actions/price-check";

function Thumb({ src, className }: { src: string | null; className: string }) {
  if (src) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={src} alt="" className={`object-cover ${className}`} />;
  }
  return (
    <div className={`flex items-center justify-center bg-muted text-muted-foreground ${className}`}>
      <Package className="size-6" />
    </div>
  );
}

function StockBadge({ item, p }: { item: PriceCheckItem; p: Dict["pcheck"] }) {
  if (item.stock.out) return <Badge variant="destructive">{p.out}</Badge>;
  if (item.stock.low) return <Badge className="bg-amber-500 text-white hover:bg-amber-500">{p.low}</Badge>;
  return null;
}

/** ບັດສິນຄ້າ: ລາຄາ 3 ລະດັບ × ທຸກຫົວໜ່ວຍ + ສະຕັອກ. ບໍ່ມີຕົ້ນທຶນ (api ບໍ່ສົ່ງມາ) */
function ProductCard({ item, onBack }: { item: PriceCheckItem; onBack?: () => void }) {
  const t = useT();
  const p = t.pcheck;
  const s = item.stock;
  return (
    <Card>
      <CardContent className="space-y-4 p-4">
        {onBack && (
          <Button variant="ghost" size="sm" className="-ml-2" onClick={onBack}>
            <ArrowLeft className="size-4" /> {p.back}
          </Button>
        )}
        <div className="flex gap-3">
          <Thumb src={item.image} className="size-20 shrink-0 rounded-md" />
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-semibold leading-tight">{item.name}</h2>
              <StockBadge item={item} p={p} />
            </div>
            <div className="text-sm text-muted-foreground">
              {p.sku}: <span className="font-mono">{item.sku}</span>
              {item.size ? ` · ${p.size}: ${item.size}` : ""} · {item.category.name}
            </div>
            {item.description && <p className="text-sm text-muted-foreground">{item.description}</p>}
          </div>
        </div>

        <div className="overflow-x-auto rounded-md border">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-xs text-muted-foreground">
              <tr>
                <th className="px-3 py-2 text-left font-medium">{p.unit}</th>
                {RETAIL_TIERS.map((tier) => (
                  <th key={tier} className="px-3 py-2 text-right font-medium">
                    {t.tier[tier]}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {item.prices.map((row) => {
                const hit = row.unitId === item.matchedUnitId;
                return (
                  <tr key={row.unitId} className={`border-t ${hit ? "bg-primary/10" : ""}`}>
                    <td className="px-3 py-2">
                      <div className="font-medium">{row.unitName}</div>
                      {row.factor !== 1 && (
                        <div className="text-xs text-muted-foreground">
                          = {formatQty(row.factor)} {item.baseUnit.name}
                        </div>
                      )}
                      {hit && (
                        <div className="text-xs text-primary">
                          <ScanBarcode className="mr-1 inline size-3" />
                          {p.scanned}
                        </div>
                      )}
                    </td>
                    {RETAIL_TIERS.map((tier) => {
                      const cell = row.prices[tier];
                      return (
                        <td key={tier} className="px-3 py-2 text-right tabular-nums">
                          <div className={tier === "RETAIL" ? "text-base font-semibold" : ""}>{formatMoney(cell.price)}</div>
                          {cell.fallback && (
                            <div className="text-xs text-muted-foreground" title={p.sameAsRetailHint}>
                              {p.sameAsRetail}
                            </div>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="text-xs text-muted-foreground">{p.noProject}</p>

        <div className="grid grid-cols-3 gap-2 text-center">
          <div className="rounded-md border p-2">
            <div className="text-xs text-muted-foreground">{p.onHand}</div>
            <div className="font-semibold tabular-nums">{formatQty(s.onHand)}</div>
          </div>
          <div className="rounded-md border p-2">
            <div className="text-xs text-muted-foreground">{p.reserved}</div>
            <div className="font-semibold tabular-nums">{formatQty(s.reserved)}</div>
          </div>
          <div className={`rounded-md border p-2 ${s.out ? "border-destructive text-destructive" : ""}`}>
            <div className="text-xs text-muted-foreground">{p.sellable}</div>
            <div className="text-lg font-bold tabular-nums">
              {formatQty(s.sellable)} <span className="text-sm font-normal">{item.baseUnit.name}</span>
            </div>
          </div>
        </div>
        {s.big && (
          <p className="text-sm text-muted-foreground">
            {p.sellable} ≈ {formatQty(s.big.whole)} {s.big.unitName}
            {s.big.rest > 0 ? ` + ${formatQty(s.big.rest)} ${item.baseUnit.name}` : ""}
          </p>
        )}
      </CardContent>
    </Card>
  );
}

/**
 * ໜ້າກວດລາຄາ: ສະແກນ / ພິມ → Enter. ພົບ 1 = ສະແດງບັດເລີຍ ແລ້ວລ້າງຊ່ອງໃຫ້ສະແກນຕໍ່,
 * ພົບຫຼາຍ = ໃຫ້ເລືອກ. ຊ່ອງວ່າງ = ປຸ່ມໝວດສິນຄ້າ
 */
export function PriceCheckClient({ categories }: { categories: PriceCheckCategory[] }) {
  const t = useT();
  const p = t.pcheck;
  const inputRef = useRef<HTMLInputElement>(null);
  const reqId = useRef(0);
  const [query, setQuery] = useState("");
  const [result, setResult] = useState<PriceCheckResult | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function run(input: { q?: string; categoryId?: string }) {
    const id = ++reqId.current;
    const q = input.q?.trim() ?? "";
    startTransition(async () => {
      const res = await priceCheck(input);
      if (id !== reqId.current) return; // ຜົນເກົ່າ (ສະແກນອັນໃໝ່ແລ້ວ)
      if (!res.ok) {
        setResult(null);
        setSelectedId(null);
        setMessage(p.error);
        return;
      }
      const r = res.result;
      setResult(r);
      if (r.items.length === 0) {
        setSelectedId(null);
        setMessage(q && q.length < 2 ? p.tooShort : p.notFound.replace("{q}", q));
        return;
      }
      setMessage(null);
      setSelectedId(r.items.length === 1 ? r.items[0].id : null);
      if (q) setQuery(""); // ພ້ອມສະແກນອັນຕໍ່ໄປ
      inputRef.current?.focus();
    });
  }

  const selected = result?.items.find((i) => i.id === selectedId) ?? null;
  const showList = !!result && result.items.length > 1 && !selected;

  return (
    <div className="space-y-4">
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (query.trim()) run({ q: query });
        }}
      >
        <div className="relative flex-1">
          <ScanBarcode className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-muted-foreground" />
          <Input
            ref={inputRef}
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={p.search}
            className="h-12 pl-10 text-base"
            maxLength={100}
            enterKeyHint="search"
            aria-label={p.search}
          />
        </div>
        <Button type="submit" className="h-12" disabled={pending || !query.trim()} aria-label={p.search}>
          <Search className="size-5" />
        </Button>
      </form>
      <p className="-mt-2 text-xs text-muted-foreground">{p.hint}</p>

      {categories.length > 0 && !selected && !showList && (
        <div className="space-y-2">
          <div className="text-sm font-medium">{p.categories}</div>
          <div className="flex flex-wrap gap-2">
            {categories.map((c) => (
              <Button key={c.id} variant="outline" size="sm" disabled={pending} onClick={() => run({ categoryId: c.id })}>
                {c.name} <span className="text-muted-foreground">({c.count})</span>
              </Button>
            ))}
          </div>
        </div>
      )}

      {message && <p className="rounded-md border border-dashed p-4 text-center text-sm text-muted-foreground">{message}</p>}

      {selected && (
        <ProductCard
          item={selected}
          onBack={result && result.items.length > 1 ? () => setSelectedId(null) : undefined}
        />
      )}

      {showList && result && (
        <div className="space-y-2">
          <div className="text-sm text-muted-foreground">
            {(result.truncated ? p.truncated : p.found).replace("{n}", String(result.items.length))}
          </div>
          {result.items.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setSelectedId(item.id)}
              className="flex w-full items-center gap-3 rounded-lg border p-2 text-left hover:bg-accent"
            >
              <Thumb src={item.image} className="size-12 shrink-0 rounded" />
              <div className="min-w-0 flex-1">
                <div className="truncate font-medium">{item.name}</div>
                <div className="text-xs text-muted-foreground">
                  <span className="font-mono">{item.sku}</span>
                  {item.size ? ` · ${item.size}` : ""}
                </div>
              </div>
              <div className="shrink-0 text-right">
                <div className="font-semibold tabular-nums">{formatMoney(item.prices[0]?.prices.RETAIL.price ?? 0)}</div>
                <div className={`text-xs tabular-nums ${item.stock.out ? "text-destructive" : "text-muted-foreground"}`}>
                  {item.stock.out ? p.out : `${formatQty(item.stock.sellable)} ${item.baseUnit.name}`}
                </div>
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
