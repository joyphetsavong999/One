"use client";

import { useState, useTransition } from "react";
import { KeyRound } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { changeOwnPassword } from "@/core/auth/actions";
import { useT } from "@/core/i18n/client";

/** ປຸ່ມ + dialog ປ່ຽນລະຫັດຜ່ານຂອງຕົນເອງ (ທຸກ role) */
export function ChangePassword() {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [pending, startTransition] = useTransition();

  function submit() {
    if (next !== confirm) return toast.error("ລະຫັດຜ່ານໃໝ່ບໍ່ກົງກັນ");
    startTransition(async () => {
      const res = await changeOwnPassword({
        currentPassword: current,
        newPassword: next,
      });
      if (res.ok) {
        toast.success(t.saveSuccess);
        setOpen(false);
        setCurrent("");
        setNext("");
        setConfirm("");
      } else toast.error(res.error);
    });
  }

  return (
    <>
      <Button variant="ghost" size="sm" onClick={() => setOpen(true)}>
        <KeyRound className="size-4" />
        <span className="hidden sm:inline">{t.user.newPassword}</span>
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>{t.user.newPassword}</DialogTitle>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              submit();
            }}
            className="space-y-3"
          >
            <div className="space-y-1.5">
              <Label>ລະຫັດຜ່ານປັດຈຸບັນ</Label>
              <Input
                type="password"
                value={current}
                onChange={(e) => setCurrent(e.target.value)}
                required
                autoFocus
              />
            </div>
            <div className="space-y-1.5">
              <Label>{t.user.newPassword}</Label>
              <Input
                type="password"
                value={next}
                onChange={(e) => setNext(e.target.value)}
                required
                minLength={6}
              />
            </div>
            <div className="space-y-1.5">
              <Label>ຢືນຢັນລະຫັດຜ່ານໃໝ່</Label>
              <Input
                type="password"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                required
                minLength={6}
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                {t.cancel}
              </Button>
              <Button type="submit" disabled={pending}>
                {t.save}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
