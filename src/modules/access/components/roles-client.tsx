"use client";

import { useState, useTransition } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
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
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useT } from "@/core/i18n/client";
import { PERMISSIONS, type AccessLevel } from "@/core/access/permissions";
import type { AppKey } from "@/core/apps";
import { deleteRole, saveRole } from "@/modules/access/actions/roles";
import { APP_KEYS } from "@/modules/access/lib/apps";
import { LEVELS, levelLabel, permissionLabel } from "./level";
import { ReadOnlyNote } from "./read-only-note";

type RoleRow = {
  id: string;
  name: string;
  note: string;
  apps: { app: AppKey; level: AccessLevel }[];
  permissions: string[];
  memberCount: number;
};

type FormState = {
  id?: string;
  name: string;
  note: string;
  apps: Partial<Record<AppKey, AccessLevel>>;
  permissions: string[];
};

const EMPTY: FormState = { name: "", note: "", apps: {}, permissions: [] };

export function RolesClient({ roles, canEdit }: { roles: RoleRow[]; canEdit: boolean }) {
  const t = useT();
  const [form, setForm] = useState<FormState>(EMPTY);
  const [open, setOpen] = useState(false);
  const [deleting, setDeleting] = useState<RoleRow | null>(null);
  const [pending, startTransition] = useTransition();

  function edit(r?: RoleRow) {
    setForm(
      r
        ? {
            id: r.id,
            name: r.name,
            note: r.note,
            apps: Object.fromEntries(r.apps.map((a) => [a.app, a.level])),
            permissions: r.permissions,
          }
        : EMPTY
    );
    setOpen(true);
  }

  function submit() {
    startTransition(async () => {
      const res = await saveRole({
        id: form.id,
        name: form.name,
        note: form.note,
        apps: Object.entries(form.apps).map(([app, level]) => ({
          app: app as AppKey,
          level: level as AccessLevel,
        })),
        permissions: form.permissions as (typeof PERMISSIONS)[number][],
      });
      if (res.ok) {
        toast.success(t.saveSuccess);
        setOpen(false);
      } else toast.error(res.error);
    });
  }

  function setLevel(app: AppKey, level: AccessLevel | null) {
    setForm((f) => {
      const apps = { ...f.apps };
      if (level) apps[app] = level;
      else delete apps[app];
      return { ...f, apps };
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
              <TableHead>{t.access.roleName}</TableHead>
              <TableHead>{t.access.members}</TableHead>
              <TableHead>{t.access.app}</TableHead>
              {canEdit && <TableHead className="w-24 text-right">{t.actions}</TableHead>}
            </TableRow>
          </TableHeader>
          <TableBody>
            {roles.map((r) => (
              <TableRow key={r.id}>
                <TableCell>
                  <div className="font-medium">{r.name}</div>
                  {r.note && <div className="text-xs text-muted-foreground">{r.note}</div>}
                </TableCell>
                <TableCell className="whitespace-nowrap">
                  {t.access.membersCount.replace("{n}", String(r.memberCount))}
                </TableCell>
                <TableCell>
                  <div className="flex flex-wrap gap-1">
                    {APP_KEYS.filter((k) => r.apps.some((a) => a.app === k)).map((k) => (
                      <Badge key={k} variant="secondary" className="font-normal">
                        {t.apps[k]}: {levelLabel(t, r.apps.find((a) => a.app === k)?.level)}
                      </Badge>
                    ))}
                    {r.permissions.map((p) => (
                      <Badge key={p} variant="outline" className="font-normal">
                        {permissionLabel(t, p)}
                      </Badge>
                    ))}
                  </div>
                </TableCell>
                {canEdit && (
                  <TableCell className="text-right">
                    <Button variant="ghost" size="icon-sm" aria-label={t.edit} onClick={() => edit(r)}>
                      <Pencil className="size-4" />
                    </Button>
                    <Button variant="ghost" size="icon-sm" aria-label={t.delete} onClick={() => setDeleting(r)}>
                      <Trash2 className="size-4 text-destructive" />
                    </Button>
                  </TableCell>
                )}
              </TableRow>
            ))}
            {roles.length === 0 && (
              <TableRow>
                <TableCell colSpan={4} className="py-8 text-center text-muted-foreground">
                  {t.noData}
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{form.id ? t.edit : t.add} — {t.access.groups}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="role-name">{t.access.roleName}</Label>
                <Input id="role-name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="role-note">{t.note}</Label>
                <Input id="role-note" value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} />
              </div>
            </div>

            <p className="text-xs text-muted-foreground">{t.access.levelHint}</p>
            <div className="overflow-x-auto rounded-lg border">
              <table className="w-full text-sm">
                <thead className="bg-muted/50">
                  <tr>
                    <th className="px-3 py-2 text-left font-medium">{t.access.app}</th>
                    {[null, ...LEVELS].map((l) => (
                      <th key={l ?? "none"} className="px-2 py-2 text-center font-medium">
                        {levelLabel(t, l)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {APP_KEYS.map((app) => (
                    <tr key={app} className="border-t">
                      <th scope="row" className="px-3 py-1.5 text-left font-normal">
                        {t.apps[app]}
                      </th>
                      {[null, ...LEVELS].map((l) => (
                        <td key={l ?? "none"} className="text-center">
                          <label className="inline-flex size-10 cursor-pointer items-center justify-center">
                            <input
                              type="radio"
                              name={`level-${app}`}
                              className="size-4 accent-primary"
                              aria-label={`${t.apps[app]}: ${levelLabel(t, l)}`}
                              checked={(form.apps[app] ?? null) === l}
                              onChange={() => setLevel(app, l)}
                            />
                          </label>
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <fieldset className="space-y-2">
              <legend className="text-sm font-medium">{t.access.specialActions}</legend>
              {PERMISSIONS.map((p) => (
                <label key={p} className="flex min-h-10 items-center gap-2 text-sm">
                  <Checkbox
                    checked={form.permissions.includes(p)}
                    onCheckedChange={(v) =>
                      setForm((f) => ({
                        ...f,
                        permissions: v ? [...f.permissions, p] : f.permissions.filter((x) => x !== p),
                      }))
                    }
                  />
                  {permissionLabel(t, p)}
                </label>
              ))}
            </fieldset>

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

      <AlertDialog open={!!deleting} onOpenChange={(o) => !o && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t.access.deleteRoleConfirm.replace("{name}", deleting?.name ?? "")}</AlertDialogTitle>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t.cancel}</AlertDialogCancel>
            <AlertDialogAction
              onClick={() =>
                startTransition(async () => {
                  if (!deleting) return;
                  const res = await deleteRole(deleting.id);
                  if (res.ok) toast.success(t.saveSuccess);
                  else toast.error(res.error);
                  setDeleting(null);
                })
              }
            >
              {t.delete}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
