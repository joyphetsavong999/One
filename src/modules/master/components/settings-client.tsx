"use client";

import { useState, useTransition } from "react";
import { Image as ImageIcon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import {
  removeDocFont,
  removeLogo,
  removeQr,
  saveDocFont,
  saveLogo,
  saveQr,
  saveSettings,
} from "@/modules/master/actions/settings";
import type { ShopSettings } from "@/core/settings";
import { useT } from "@/core/i18n/client";

export function SettingsClient({
  settings,
  hasLogo,
  hasQr,
}: {
  settings: ShopSettings;
  hasLogo: boolean;
  hasQr: boolean;
}) {
  const t = useT();
  const [form, setForm] = useState(settings);
  const [pending, startTransition] = useTransition();
  const [logoShown, setLogoShown] = useState(hasLogo);
  const [logoVer, setLogoVer] = useState(0); // bust cache ຫຼັງອັບໂຫຼດ
  const [qrShown, setQrShown] = useState(hasQr);
  const [qrVer, setQrVer] = useState(0);

  function submit() {
    startTransition(async () => {
      const res = await saveSettings(form);
      if (res.ok) toast.success(t.saveSuccess);
      else toast.error(res.error);
    });
  }

  function uploadLogo(file: File) {
    const fd = new FormData();
    fd.append("logo", file);
    startTransition(async () => {
      const res = await saveLogo(fd);
      if (res.ok) {
        toast.success(t.saveSuccess);
        setLogoShown(true);
        setLogoVer((v) => v + 1);
      } else toast.error(res.error);
    });
  }

  function deleteLogo() {
    startTransition(async () => {
      const res = await removeLogo();
      if (res.ok) {
        toast.success(t.saveSuccess);
        setLogoShown(false);
      } else toast.error(res.error);
    });
  }

  function uploadQr(file: File) {
    const fd = new FormData();
    fd.append("qr", file);
    startTransition(async () => {
      const res = await saveQr(fd);
      if (res.ok) {
        toast.success(t.saveSuccess);
        setQrShown(true);
        setQrVer((v) => v + 1);
      } else toast.error(res.error);
    });
  }

  function deleteQr() {
    startTransition(async () => {
      const res = await removeQr();
      if (res.ok) {
        toast.success(t.saveSuccess);
        setQrShown(false);
      } else toast.error(res.error);
    });
  }

  function uploadDocFont(file: File) {
    const fd = new FormData();
    fd.append("font", file);
    startTransition(async () => {
      const res = await saveDocFont(fd);
      if (res.ok) {
        toast.success(t.saveSuccess);
        setForm((f) => ({
          ...f,
          doc_font: "custom",
          doc_font_custom_name: file.name.replace(/\.[^.]+$/, ""),
        }));
      } else toast.error(res.error);
    });
  }

  function deleteDocFont() {
    startTransition(async () => {
      const res = await removeDocFont();
      if (res.ok) {
        toast.success(t.saveSuccess);
        setForm((f) => ({
          ...f,
          doc_font: f.doc_font === "custom" ? "phetsarath" : f.doc_font,
          doc_font_custom_name: "",
        }));
      } else toast.error(res.error);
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
            <Textarea
              rows={2}
              value={form.shop_name}
              onChange={(e) => setForm({ ...form, shop_name: e.target.value })}
              required
            />
            <p className="text-xs text-muted-foreground">{t.setting.shopNameHint}</p>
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
          <div className="space-y-1.5">
            <Label>{t.setting.shopEmail}</Label>
            <Input
              type="email"
              value={form.shop_email}
              onChange={(e) => setForm({ ...form, shop_email: e.target.value })}
            />
          </div>
          <div className="space-y-1.5">
            <Label>{t.setting.headerTop}</Label>
            <Textarea
              rows={4}
              value={form.doc_header_top}
              onChange={(e) =>
                setForm({ ...form, doc_header_top: e.target.value })
              }
            />
            <p className="text-xs text-muted-foreground">
              {t.setting.headerTopHint}
            </p>
          </div>
          <div className="space-y-1.5">
            <Label>{t.setting.addr2}</Label>
            <Input
              value={form.doc_addr2}
              onChange={(e) => setForm({ ...form, doc_addr2: e.target.value })}
            />
            <p className="text-xs text-muted-foreground">{t.setting.addr2Hint}</p>
          </div>
          <div className="space-y-1.5">
            <Label>{t.setting.phone2}</Label>
            <Input
              value={form.doc_phone2}
              onChange={(e) => setForm({ ...form, doc_phone2: e.target.value })}
            />
          </div>
          <div className="space-y-1.5">
            <Label>{t.setting.logo}</Label>
            <div className="flex items-start gap-3">
              {logoShown ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={`/api/logo?v=${logoVer}`}
                  alt="logo"
                  className="size-16 shrink-0 rounded-lg border object-contain p-1"
                />
              ) : (
                <div className="flex size-16 shrink-0 items-center justify-center rounded-lg border border-dashed text-muted-foreground">
                  <ImageIcon className="size-6" />
                </div>
              )}
              <div className="min-w-0 space-y-1.5">
                <Input
                  type="file"
                  accept="image/*"
                  disabled={pending}
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) uploadLogo(f);
                    e.target.value = "";
                  }}
                />
                <p className="text-xs text-muted-foreground">{t.setting.logoHint}</p>
                {logoShown && (
                  <Button
                    type="button"
                    variant="outline"
                    size="xs"
                    disabled={pending}
                    onClick={deleteLogo}
                  >
                    {t.delete}
                  </Button>
                )}
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t.setting.posTitle}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-1.5">
          <Label htmlFor="pos-max-discount">{t.setting.posMaxDiscount}</Label>
          <Input
            id="pos-max-discount"
            type="number"
            min={0}
            max={100}
            step="any"
            className="max-w-40"
            value={form.pos_max_discount_pct}
            onChange={(e) => setForm({ ...form, pos_max_discount_pct: e.target.value })}
            required
          />
          <p className="text-xs text-muted-foreground">{t.setting.posMaxDiscountHint}</p>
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
          <CardTitle className="text-base">{t.setting.docStyle}</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label>{t.setting.font}</Label>
            <Select
              value={form.doc_font || "phetsarath"}
              onValueChange={(v) => setForm({ ...form, doc_font: v })}
            >
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="phetsarath">
                  {t.setting.fontPhetsarath}
                </SelectItem>
                <SelectItem value="sans">{t.setting.fontSans}</SelectItem>
                <SelectItem value="looped">{t.setting.fontLooped}</SelectItem>
                <SelectItem value="serif">{t.setting.fontSerif}</SelectItem>
                {form.doc_font_custom_name && (
                  <SelectItem value="custom">
                    {t.setting.fontCustom} — {form.doc_font_custom_name}
                  </SelectItem>
                )}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>{t.setting.fontCustom}</Label>
            <div className="flex items-center gap-2">
              <Input
                type="file"
                accept=".ttf,.otf,.woff,.woff2"
                disabled={pending}
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) uploadDocFont(f);
                  e.target.value = "";
                }}
              />
              {form.doc_font_custom_name && (
                <Button
                  type="button"
                  variant="outline"
                  size="xs"
                  className="shrink-0"
                  disabled={pending}
                  onClick={deleteDocFont}
                >
                  {t.delete}
                </Button>
              )}
            </div>
            <p className="text-xs text-muted-foreground">
              {t.setting.fontCustomHint}
            </p>
          </div>
          <div className="space-y-1.5">
            <Label>{t.setting.fontSize}</Label>
            <Select
              value={form.doc_font_size || "md"}
              onValueChange={(v) => setForm({ ...form, doc_font_size: v })}
            >
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="sm">{t.setting.sizeSmall}</SelectItem>
                <SelectItem value="md">{t.setting.sizeNormal}</SelectItem>
                <SelectItem value="lg">{t.setting.sizeLarge}</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>{t.setting.logoPos}</Label>
            <Select
              value={form.doc_logo_pos || "left"}
              onValueChange={(v) => setForm({ ...form, doc_logo_pos: v })}
            >
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="left">{t.setting.alignLeft}</SelectItem>
                <SelectItem value="right">{t.setting.alignRight}</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>{t.setting.headerAlign}</Label>
            <Select
              value={form.doc_header_align || "center"}
              onValueChange={(v) => setForm({ ...form, doc_header_align: v })}
            >
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="left">{t.setting.alignLeft}</SelectItem>
                <SelectItem value="center">{t.setting.alignCenter}</SelectItem>
                <SelectItem value="right">{t.setting.alignRight}</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>{t.setting.titleAlign}</Label>
            <Select
              value={form.doc_title_align || "center"}
              onValueChange={(v) => setForm({ ...form, doc_title_align: v })}
            >
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="left">{t.setting.alignLeft}</SelectItem>
                <SelectItem value="center">{t.setting.alignCenter}</SelectItem>
                <SelectItem value="right">{t.setting.alignRight}</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>{t.setting.totalsPos}</Label>
            <Select
              value={form.doc_totals_pos || "right"}
              onValueChange={(v) => setForm({ ...form, doc_totals_pos: v })}
            >
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="left">{t.setting.alignLeft}</SelectItem>
                <SelectItem value="right">{t.setting.alignRight}</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>{t.setting.footerAlign}</Label>
            <Select
              value={form.doc_footer_align || "left"}
              onValueChange={(v) => setForm({ ...form, doc_footer_align: v })}
            >
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="left">{t.setting.alignLeft}</SelectItem>
                <SelectItem value="center">{t.setting.alignCenter}</SelectItem>
                <SelectItem value="right">{t.setting.alignRight}</SelectItem>
              </SelectContent>
            </Select>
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
            <Label>{t.setting.qr}</Label>
            <div className="flex items-start gap-3">
              {qrShown ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={`/api/qr?v=${qrVer}`}
                  alt="qr"
                  className="size-16 shrink-0 rounded-lg border object-contain p-1"
                />
              ) : (
                <div className="flex size-16 shrink-0 items-center justify-center rounded-lg border border-dashed text-muted-foreground">
                  <ImageIcon className="size-6" />
                </div>
              )}
              <div className="min-w-0 space-y-1.5">
                <Input
                  type="file"
                  accept="image/*"
                  disabled={pending}
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) uploadQr(f);
                    e.target.value = "";
                  }}
                />
                <p className="text-xs text-muted-foreground">{t.setting.qrHint}</p>
                {qrShown && (
                  <Button
                    type="button"
                    variant="outline"
                    size="xs"
                    disabled={pending}
                    onClick={deleteQr}
                  >
                    {t.delete}
                  </Button>
                )}
              </div>
            </div>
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
