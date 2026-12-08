"use client";

import { useActionState } from "react";
import { LoaderCircle } from "lucide-react";
import { authenticate } from "@/core/auth/actions";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
// ໜ້າ login ເປັນພາສາລາວສະເໝີ (ບໍ່ມີປຸ່ມປ່ຽນພາສາ) — ພາສາທີ່ເລືອກໃຊ້ຫຼັງເຂົ້າລະບົບ
import { t } from "@/core/i18n/lo";

export function LoginForm() {
  const [errorMessage, formAction, isPending] = useActionState(
    authenticate,
    undefined
  );

  return (
    <Card>
      <CardContent className="pt-6">
        <form action={formAction} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="username">{t.username}</Label>
            <Input
              id="username"
              name="username"
              autoComplete="username"
              autoFocus
              required
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="password">{t.password}</Label>
            <Input
              id="password"
              name="password"
              type="password"
              autoComplete="current-password"
              required
            />
          </div>
          {errorMessage && (
            <p className="text-sm text-destructive">{errorMessage}</p>
          )}
          <Button type="submit" className="w-full" disabled={isPending}>
            {isPending && <LoaderCircle className="size-4 animate-spin" />}
            {t.login}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
