import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { Dict } from "@/core/i18n/lo";

/** ຟອມເລືອກຊ່ວງວັນທີ (GET) — ໃຊ້ໄດ້ໃນ server component */
export function DateRangeForm({ t, from, to, hideFrom, extra }: { t: Dict; from: string; to: string; hideFrom?: boolean; extra?: Record<string, string> }) {
  return (
    <form className="flex flex-wrap items-end gap-2" method="get">
      {extra && Object.entries(extra).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      {!hideFrom && (
        <div className="space-y-1">
          <Label htmlFor="rng-from">{t.acc.fromDate}</Label>
          <Input id="rng-from" type="date" name="from" defaultValue={from} className="w-40" />
        </div>
      )}
      <div className="space-y-1">
        <Label htmlFor="rng-to">{hideFrom ? t.acc.asOf : t.acc.toDate}</Label>
        <Input id="rng-to" type="date" name="to" defaultValue={to} className="w-40" />
      </div>
      <Button type="submit" variant="outline">
        {t.acc.show}
      </Button>
    </form>
  );
}
