"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { useT } from "@/core/i18n/client";
import { PERMISSIONS, mergeAccess, type AccessLevel } from "@/core/access/permissions";
import type { AppKey } from "@/core/apps";
import { saveUserAccess } from "@/modules/access/actions/user-access";
import { APP_KEYS } from "@/modules/access/lib/apps";
import { LEVELS, levelLabel, permissionLabel } from "./level";
import { ReadOnlyNote } from "./read-only-note";

type Detail = {
  isOwner: boolean;
  groups: { name: string; apps: { app: AppKey; level: AccessLevel }[]; permissions: string[] }[];
  personalApps: { app: AppKey; level: AccessLevel }[];
  personalPermissions: { permission: string; allow: boolean }[];
};

const selectCls =
  "h-10 rounded-md border bg-background px-2 text-sm disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-primary";

export function UserAccessClient({
  users,
  userId,
  detail,
  canEdit,
}: {
  users: { id: string; name: string; code: string | null; isOwner: boolean }[];
  userId: string | null;
  detail: Detail | null;
  canEdit: boolean;
}) {
  const t = useT();
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [apps, setApps] = useState<Partial<Record<AppKey, AccessLevel>>>(() =>
    Object.fromEntries((detail?.personalApps ?? []).map((a) => [a.app, a.level]))
  );
  const [perms, setPerms] = useState<Record<string, boolean>>(() =>
    Object.fromEntries((detail?.personalPermissions ?? []).map((p) => [p.permission, p.allow]))
  );

  const groupApps = useMemo(
    () => mergeAccess({ owner: false, roleApps: detail?.groups.flatMap((g) => g.apps) ?? [], rolePerms: [], userApps: [], userPerms: [] }).apps,
    [detail]
  );
  const groupPerms = useMemo(() => new Set(detail?.groups.flatMap((g) => g.permissions) ?? []), [detail]);
  const effective = mergeAccess({
    owner: detail?.isOwner ?? false,
    roleApps: detail?.groups.flatMap((g) => g.apps) ?? [],
    rolePerms: [...groupPerms],
    userApps: Object.entries(apps).map(([app, level]) => ({ app: app as AppKey, level: level as AccessLevel })),
    userPerms: Object.entries(perms).map(([permission, allow]) => ({ permission, allow })),
  });

  function save() {
    if (!userId) return;
    startTransition(async () => {
      const res = await saveUserAccess({
        userId,
        apps: APP_KEYS.map((app) => ({ app, level: apps[app] ?? null })),
        permissions: PERMISSIONS.map((permission) => ({
          permission,
          allow: permission in perms ? perms[permission] : null,
        })),
      });
      if (res.ok) toast.success(t.saveSuccess);
      else toast.error(res.error);
    });
  }

  const editable = canEdit && !!detail && !detail.isOwner;

  return (
    <div className="space-y-4">
      {!canEdit && <ReadOnlyNote />}
      <div className="flex flex-wrap items-end gap-3">
        <div className="space-y-1.5">
          <Label htmlFor="pick-user">{t.access.pickUser}</Label>
          <select
            id="pick-user"
            className={`${selectCls} min-w-64`}
            value={userId ?? ""}
            onChange={(e) => router.push(`/access/user-access?user=${e.target.value}`)}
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
        {detail && (
          <div className="flex flex-wrap gap-1 pb-2">
            {detail.isOwner ? (
              <Badge>{t.user.roleOwner}</Badge>
            ) : detail.groups.length > 0 ? (
              detail.groups.map((g) => (
                <Badge key={g.name} variant="secondary" className="font-normal">
                  {g.name}
                </Badge>
              ))
            ) : (
              <span className="text-xs text-muted-foreground">{t.access.noGroups}</span>
            )}
          </div>
        )}
      </div>

      {detail && (
        <>
          <p className="text-xs text-muted-foreground">
            {detail.isOwner ? t.access.ownerHint : t.access.personalHint}
          </p>
          <div className="overflow-x-auto rounded-lg border">
            <table className="w-full text-sm">
              <thead className="bg-muted/50">
                <tr>
                  <th className="px-3 py-2 text-left font-medium">{t.access.app}</th>
                  <th className="px-3 py-2 text-left font-medium">{t.access.fromGroups}</th>
                  <th className="px-3 py-2 text-left font-medium">{t.access.personal}</th>
                  <th className="px-3 py-2 text-left font-medium">{t.access.effective}</th>
                </tr>
              </thead>
              <tbody>
                {APP_KEYS.map((app) => {
                  const eff = effective.owner ? "MANAGE" : effective.apps[app];
                  return (
                    <tr key={app} className="border-t">
                      <th scope="row" className="px-3 py-1.5 text-left font-normal">
                        {t.apps[app]}
                      </th>
                      <td className="px-3 text-muted-foreground">{levelLabel(t, groupApps[app])}</td>
                      <td className="px-3 py-1">
                        <select
                          className={selectCls}
                          aria-label={`${t.apps[app]} — ${t.access.personal}`}
                          disabled={!editable}
                          value={apps[app] ?? ""}
                          onChange={(e) =>
                            setApps((a) => {
                              const next = { ...a };
                              if (e.target.value) next[app] = e.target.value as AccessLevel;
                              else delete next[app];
                              return next;
                            })
                          }
                        >
                          <option value="">{t.access.inherit}</option>
                          {LEVELS.map((l) => (
                            <option key={l} value={l}>
                              {levelLabel(t, l)}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-3">
                        <Badge variant={eff ? "default" : "outline"} className="font-normal">
                          {levelLabel(t, eff)}
                        </Badge>
                      </td>
                    </tr>
                  );
                })}
                <tr className="border-t bg-muted/30">
                  <th colSpan={4} className="px-3 py-2 text-left font-medium">
                    {t.access.specialActions}
                  </th>
                </tr>
                {PERMISSIONS.map((p) => {
                  const has = effective.owner || effective.perms.includes(p);
                  return (
                    <tr key={p} className="border-t">
                      <th scope="row" className="px-3 py-1.5 text-left font-normal">
                        {permissionLabel(t, p)}
                      </th>
                      <td className="px-3 text-muted-foreground">{groupPerms.has(p) ? "✓" : "—"}</td>
                      <td className="px-3 py-1">
                        <select
                          className={selectCls}
                          aria-label={`${permissionLabel(t, p)} — ${t.access.personal}`}
                          disabled={!editable}
                          value={p in perms ? (perms[p] ? "allow" : "deny") : ""}
                          onChange={(e) =>
                            setPerms((cur) => {
                              const next = { ...cur };
                              if (e.target.value === "") delete next[p];
                              else next[p] = e.target.value === "allow";
                              return next;
                            })
                          }
                        >
                          <option value="">{t.access.inherit}</option>
                          <option value="allow">{t.access.allow}</option>
                          <option value="deny">{t.access.deny}</option>
                        </select>
                      </td>
                      <td className="px-3">
                        <Badge variant={has ? "default" : "outline"} className="font-normal">
                          {has ? "✓" : "—"}
                        </Badge>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {editable && (
            <div className="flex justify-end">
              <Button onClick={save} disabled={pending}>
                {t.save}
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
