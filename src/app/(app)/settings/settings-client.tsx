"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { saveSettings } from "@/actions/settings";
import type { ShopSettings } from "@/lib/settings";
import { t } from "@/lib/i18n/lo";

export function SettingsClient({ settings }: { settings: ShopSettings }) {
  const [form, setForm] = useState(settings);
  const [pending, startTransition] = useTransition();

  function submit() {
    startTransition(async () => {
      const res = await saveSettings(form);
      if (res.ok) toast.success(t.saveSuccess);
      else toast.error(res.error);
    });
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
      className="max-w-lg space-y-4"
    >
      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t.appName}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="space-y-1.5">
            <Label>{t.setting.shopName}</Label>
            <Input
              value={form.shop_name}
              onChange={(e) => setForm({ ...form, shop_name: e.target.value })}
              required
            />
          </div>
          <div className="space-y-1.5">
            <Label>{t.setting.shopAddress}</Label>
            <Textarea
              rows={2}
              value={form.shop_address}
              onChange={(e) => setForm({ ...form, shop_address: e.target.value })}
            />
          </div>
          <div className="space-y-1.5">
            <Label>{t.setting.shopPhone}</Label>
            <Input
              value={form.shop_phone}
              onChange={(e) => setForm({ ...form, shop_phone: e.target.value })}
            />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">ເຣດແລກປ່ຽນ</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label>{t.setting.rateThb}</Label>
            <Input
              type="number"
              min={0}
              step="any"
              value={form.rate_THB}
              onChange={(e) => setForm({ ...form, rate_THB: e.target.value })}
              required
            />
          </div>
          <div className="space-y-1.5">
            <Label>{t.setting.rateUsd}</Label>
            <Input
              type="number"
              min={0}
              step="any"
              value={form.rate_USD}
              onChange={(e) => setForm({ ...form, rate_USD: e.target.value })}
              required
            />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t.doc.invoice}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="space-y-1.5">
            <Label>{t.setting.bankInfo}</Label>
            <Textarea
              rows={4}
              value={form.bank_info}
              onChange={(e) => setForm({ ...form, bank_info: e.target.value })}
            />
          </div>
          <div className="space-y-1.5">
            <Label>{t.setting.docRemark}</Label>
            <Textarea
              rows={3}
              value={form.doc_remark}
              onChange={(e) => setForm({ ...form, doc_remark: e.target.value })}
            />
          </div>
        </CardContent>
      </Card>

      <Button type="submit" disabled={pending}>
        {t.save}
      </Button>
    </form>
  );
}
