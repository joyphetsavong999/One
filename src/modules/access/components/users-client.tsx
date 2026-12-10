"use client";

import { useState, useTransition } from "react";
import { format } from "date-fns";
import { LogOut, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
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
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { enterAdvance } from "@/core/enter-advance";
import { useT } from "@/core/i18n/client";
import { deleteUser, forceLogout, saveUser } from "@/modules/access/actions/users";
import { ReadOnlyNote } from "./read-only-note";

type UserRow = {
  id: string;
  name: string;
  username: string;
  code: string | null;
  isOwner: boolean;
  isActive: boolean;
  resigned: boolean;
  roleIds: string[];
  lastLoginAt: Date | string | null; // ISO string ເມື່ອມາຈາກ api
};

type RoleOption = { id: string; name: string };

type FormState = {
  id?: string;
  name: string;
  password: string;
  isOwner: boolean;
  isActive: boolean;
  roleIds: string[];
};

const EMPTY: FormState = { name: "", password: "", isOwner: false, isActive: true, roleIds: [] };

type Confirm = { kind: "delete" | "logout"; user: UserRow } | null;

export function UsersClient({
  users,
  roles,
  canEdit,
  currentUserId,
}: {
  users: UserRow[];
  roles: RoleOption[];
  canEdit: boolean;
  currentUserId: string;
}) {
  const t = useT();
  const [form, setForm] = useState<FormState>(EMPTY);
  const [open, setOpen] = useState(false);
  const [confirm, setConfirm] = useState<Confirm>(null);
  const [pending, startTransition] = useTransition();
  const roleName = new Map(roles.map((r) => [r.id, r.name]));

  function edit(u?: UserRow) {
    setForm(
      u
        ? { id: u.id, name: u.name, password: "", isOwner: u.isOwner, isActive: u.isActive, roleIds: u.roleIds }
        : EMPTY
    );
    setOpen(true);
  }

  function submit() {
    startTransition(async () => {
      const res = await saveUser(form);
      if (res.ok) {
        toast.success(t.saveSuccess);
        setOpen(false);
      } else toast.error(res.error);
    });
  }

  function runConfirm() {
    if (!confirm) return;
    const { kind, user } = confirm;
    startTransition(async () => {
      const res = kind === "delete" ? await deleteUser(user.id) : await forceLogout(user.id);
      if (res.ok) toast.success(kind === "logout" ? t.access.forceLogoutDone : t.saveSuccess);
      else toast.error(res.error);
      setConfirm(null);
    });
  }

  return (
    <div className="space-y-3">
      {canEdit ? (
        <div className="flex justify-end">
          <Button size="sm" onClick={() => edit()}>
            <Plus className="size-4" />
            {t.add}
          </Button>
        </div>
      ) : (
        <ReadOnlyNote />
      )}

      <div className="overflow-x-auto rounded-lg border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t.employeeCode}</TableHead>
              <TableHead>{t.user.name}</TableHead>
              <TableHead>{t.access.groups}</TableHead>
              <TableHead>{t.status}</TableHead>
              <TableHead>{t.access.lastLogin}</TableHead>
              {canEdit && <TableHead className="w-32 text-right">{t.actions}</TableHead>}
            </TableRow>
          </TableHeader>
          <TableBody>
            {users.map((u) => {
              const self = u.id === currentUserId;
              return (
                <TableRow key={u.id} className={!u.isActive || u.resigned ? "opacity-50" : ""}>
                  <TableCell className="font-mono text-xs">{u.code ?? u.username}</TableCell>
                  <TableCell className="font-medium">{u.name}</TableCell>
                  <TableCell>
                    <div className="flex flex-wrap gap-1">
                      {u.isOwner ? (
                        <Badge>{t.user.roleOwner}</Badge>
                      ) : u.roleIds.length > 0 ? (
                        u.roleIds.map((id) => (
                          <Badge key={id} variant="secondary" className="font-normal">
                            {roleName.get(id) ?? id}
                          </Badge>
                        ))
                      ) : (
                        <span className="text-xs text-muted-foreground">{t.access.noGroups}</span>
                      )}
                    </div>
                  </TableCell>
                  <TableCell>
                    {u.isActive && !u.resigned ? (
                      <Badge variant="outline">{t.user.active}</Badge>
                    ) : (
                      <Badge variant="secondary">—</Badge>
                    )}
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                    {u.lastLoginAt ? format(u.lastLoginAt, "dd/MM/yyyy HH:mm") : "—"}
                  </TableCell>
                  {canEdit && (
                    <TableCell className="whitespace-nowrap text-right">
                      <Button variant="ghost" size="icon-sm" aria-label={t.edit} title={t.edit} onClick={() => edit(u)}>
                        <Pencil className="size-4" />
                      </Button>
                      {!self && (
                        <>
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            aria-label={t.access.forceLogout}
                            title={t.access.forceLogout}
                            onClick={() => setConfirm({ kind: "logout", user: u })}
                          >
                            <LogOut className="size-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            aria-label={t.delete}
                            title={t.delete}
                            onClick={() => setConfirm({ kind: "delete", user: u })}
                          >
                            <Trash2 className="size-4 text-destructive" />
                          </Button>
                        </>
                      )}
                    </TableCell>
                  )}
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{form.id ? t.edit : t.add} — {t.access.employee}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4" onKeyDown={enterAdvance}>
            <div className="space-y-1.5">
              <Label htmlFor="user-name">{t.user.name}</Label>
              <Input id="user-name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
              {!form.id && <p className="text-xs text-muted-foreground">{t.access.loginHint}</p>}
            </div>
            {!form.id && (
              <div className="space-y-1.5">
                <Label htmlFor="user-password">{t.password}</Label>
                <Input
                  id="user-password"
                  type="password"
                  autoComplete="new-password"
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                />
                <p className="text-xs text-muted-foreground">{t.access.passwordMin}</p>
              </div>
            )}
            <label className="flex min-h-10 items-center justify-between gap-3 text-sm">
              <span>
                {t.access.isOwner}
                <span className="block text-xs text-muted-foreground">{t.access.ownerHint}</span>
              </span>
              <Switch checked={form.isOwner} onCheckedChange={(v) => setForm({ ...form, isOwner: v })} />
            </label>
            {!form.isOwner && (
              <fieldset className="space-y-1">
                <legend className="text-sm font-medium">{t.access.groups}</legend>
                {roles.map((r) => (
                  <label key={r.id} className="flex min-h-10 items-center gap-2 text-sm">
                    <Checkbox
                      checked={form.roleIds.includes(r.id)}
                      onCheckedChange={(v) =>
                        setForm((f) => ({
                          ...f,
                          roleIds: v ? [...f.roleIds, r.id] : f.roleIds.filter((x) => x !== r.id),
                        }))
                      }
                    />
                    {r.name}
                  </label>
                ))}
              </fieldset>
            )}
            <label className="flex min-h-10 items-center justify-between gap-3 text-sm">
              {t.user.active}
              <Switch checked={form.isActive} onCheckedChange={(v) => setForm({ ...form, isActive: v })} />
            </label>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setOpen(false)}>
                {t.cancel}
              </Button>
              <Button onClick={submit} disabled={pending || !form.name.trim()}>
                {t.save}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!confirm} onOpenChange={(o) => !o && setConfirm(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {confirm?.kind === "logout"
                ? t.access.forceLogoutConfirm.replace("{name}", confirm.user.name)
                : `${t.deleteConfirm} ${confirm?.user.name ?? ""}`}
            </AlertDialogTitle>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t.cancel}</AlertDialogCancel>
            <AlertDialogAction onClick={runConfirm} disabled={pending}>
              {confirm?.kind === "logout" ? t.access.forceLogout : t.delete}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
