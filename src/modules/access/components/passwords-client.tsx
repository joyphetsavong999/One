"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useT } from "@/core/i18n/client";
import { resetPassword } from "@/modules/access/actions/passwords";

/** ປ່ຽນ / ຣີເຊັດລະຫັດຜ່ານ — ສະເພາະເຈົ້າຂອງຮ້ານ (ໜ້ານີ້ຕ້ອງມີສິດ MANAGE ໃນແອັບຈັດການສິດ) */
export function PasswordsClient({ users }: { users: { id: string; name: string; code: string | null }[] }) {
  const t = useT();
  const [userId, setUserId] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [pending, startTransition] = useTransition();
  const mismatch = confirm.length > 0 && password !== confirm;

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (password.length < 6) return toast.error(t.access.passwordMin);
    if (password !== confirm) return toast.error(t.access.passwordMismatch);
    startTransition(async () => {
      const res = await resetPassword({ userId, password });
      if (res.ok) {
        toast.success(t.access.resetDone);
        setPassword("");
        setConfirm("");
      } else toast.error(res.error);
    });
  }

  return (
    <form onSubmit={submit} className="max-w-md space-y-4 rounded-lg border p-4">
      <div className="space-y-1.5">
        <Label htmlFor="pw-user">{t.access.pickUser}</Label>
        <select
          id="pw-user"
          required
          className="h-10 w-full rounded-md border bg-background px-2 text-sm focus-visible:outline-2 focus-visible:outline-primary"
          value={userId}
          onChange={(e) => setUserId(e.target.value)}
        >
          <option value="" disabled>
            —
          </option>
          {users.map((u) => (
            <option key={u.id} value={u.id}>
              {u.code ? `${u.code} · ` : ""}
              {u.name}
            </option>
          ))}
        </select>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="pw-new">{t.user.newPassword}</Label>
        <Input id="pw-new" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
        <p className="text-xs text-muted-foreground">{t.access.passwordMin}</p>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="pw-confirm">{t.access.confirmPassword}</Label>
        <Input
          id="pw-confirm"
          type="password"
          autoComplete="new-password"
          aria-invalid={mismatch}
          aria-describedby={mismatch ? "pw-mismatch" : undefined}
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
        />
        {mismatch && (
          <p id="pw-mismatch" className="text-xs text-destructive">
            {t.access.passwordMismatch}
          </p>
        )}
      </div>
      <p className="text-xs text-muted-foreground">{t.access.resetHint}</p>
      <div className="flex justify-end">
        <Button type="submit" disabled={pending || !userId}>
          {t.save}
        </Button>
      </div>
    </form>
  );
}
