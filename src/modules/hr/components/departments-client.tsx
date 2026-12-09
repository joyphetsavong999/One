"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, Pencil, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useT } from "@/core/i18n/client";
import { deleteDepartment, saveDepartment } from "@/modules/hr/actions/employees";

type Dept = { id: string; name: string; count: number };

export function DepartmentsClient({ departments, canManage }: { departments: Dept[]; canManage: boolean }) {
  const t = useT();
  const router = useRouter();
  const [name, setName] = useState("");
  const [editing, setEditing] = useState<{ id: string; name: string } | null>(null);
  const [pending, startTransition] = useTransition();
  const run = (fn: () => Promise<{ ok: boolean; error?: string }>, after?: () => void) =>
    startTransition(async () => {
      const res = await fn();
      if (res.ok) {
        after?.();
        router.refresh();
      } else toast.error(res.error);
    });
  return (
    <div className="max-w-xl space-y-3">
      {canManage && (
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            run(() => saveDepartment({ name }), () => setName(""));
          }}
        >
          <Input placeholder={t.hr.addDepartment} aria-label={t.hr.addDepartment} value={name} onChange={(e) => setName(e.target.value)} />
          <Button type="submit" disabled={pending || !name.trim()}>
            {t.add}
          </Button>
        </form>
      )}
      <div className="divide-y rounded-xl border bg-card">
        {departments.map((d) => (
          <div key={d.id} className="flex items-center gap-2 px-3 py-2 text-sm">
            {editing?.id === d.id ? (
              <>
                <Input aria-label={t.hr.department} value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} />
                <Button size="icon" variant="ghost" aria-label={t.save} disabled={pending} onClick={() => run(() => saveDepartment(editing), () => setEditing(null))}>
                  <Check className="size-4" />
                </Button>
              </>
            ) : (
              <>
                <span className="flex-1">{d.name}</span>
                <span className="text-xs text-muted-foreground">{t.hr.members.replace("{n}", String(d.count))}</span>
                {canManage && (
                  <>
                    <Button size="icon" variant="ghost" aria-label={t.edit} onClick={() => setEditing({ id: d.id, name: d.name })}>
                      <Pencil className="size-4" />
                    </Button>
                    <Button size="icon" variant="ghost" aria-label={t.delete} disabled={pending || d.count > 0} onClick={() => run(() => deleteDepartment(d.id))}>
                      <Trash2 className="size-4" />
                    </Button>
                  </>
                )}
              </>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
