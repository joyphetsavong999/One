"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Pencil, Plus } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatMoney } from "@/core/currency";
import { useT } from "@/core/i18n/client";
import { saveEmployee } from "@/modules/hr/actions/employees";

type Emp = {
  id: string;
  code: string;
  name: string;
  departmentId: string | null;
  department: string | null;
  position: string | null;
  phone: string | null;
  status: "ACTIVE" | "RESIGNED";
  startDate: string | null;
  baseSalary: number | null;
  hasLogin: boolean;
};
type Dept = { id: string; name: string };

const selectCls = "h-10 w-full rounded-md border bg-background px-2 text-sm";

export function EmployeesClient({ employees, departments, canManage }: { employees: Emp[]; departments: Dept[]; canManage: boolean }) {
  const t = useT();
  const [editing, setEditing] = useState<Emp | "new" | null>(null);
  const [q, setQ] = useState("");
  const showSalary = employees.some((e) => e.baseSalary !== null);
  const rows = employees.filter((e) => !q || `${e.code} ${e.name} ${e.position ?? ""} ${e.department ?? ""}`.toLowerCase().includes(q.toLowerCase()));
  return (
    <div className="space-y-3">
      <p className="text-xs text-muted-foreground">{t.hr.employeeHint}</p>
      <div className="flex flex-wrap gap-2">
        <Input placeholder={t.search} value={q} onChange={(e) => setQ(e.target.value)} className="max-w-xs" aria-label={t.search} />
        {canManage && (
          <Button size="sm" onClick={() => setEditing("new")}>
            <Plus className="size-4" />
            {t.hr.addEmployee}
          </Button>
        )}
      </div>
      <div className="overflow-x-auto rounded-xl border bg-card">
        <table className="w-full text-sm">
          <thead className="bg-muted/50 text-left">
            <tr>
              <th className="p-2">{t.hr.code}</th>
              <th className="p-2">{t.hr.name}</th>
              <th className="p-2">{t.hr.department}</th>
              <th className="p-2">{t.hr.position}</th>
              <th className="p-2">{t.hr.phone}</th>
              {showSalary && <th className="p-2 text-right">{t.hr.salary}</th>}
              <th className="p-2">{t.hr.status}</th>
              {canManage && <th className="p-2" />}
            </tr>
          </thead>
          <tbody>
            {rows.map((e) => (
              <tr key={e.id} className={`border-t ${e.status === "RESIGNED" ? "text-muted-foreground" : ""}`}>
                <td className="p-2 font-mono">{e.code}</td>
                <td className="p-2">{e.name}</td>
                <td className="p-2">{e.department ?? "—"}</td>
                <td className="p-2">{e.position ?? "—"}</td>
                <td className="p-2">{e.phone ?? "—"}</td>
                {showSalary && <td className="p-2 text-right tabular-nums">{e.baseSalary ? formatMoney(e.baseSalary) : "—"}</td>}
                <td className="p-2">
                  <Badge variant={e.status === "ACTIVE" ? "outline" : "secondary"}>{t.hr[e.status]}</Badge>
                </td>
                {canManage && (
                  <td className="p-2 text-right">
                    <Button size="icon" variant="ghost" aria-label={t.edit} onClick={() => setEditing(e)}>
                      <Pencil className="size-4" />
                    </Button>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {editing && <EmployeeDialog emp={editing === "new" ? null : editing} departments={departments} onClose={() => setEditing(null)} />}
    </div>
  );
}

function EmployeeDialog({ emp, departments, onClose }: { emp: Emp | null; departments: Dept[]; onClose: () => void }) {
  const t = useT();
  const router = useRouter();
  const [v, setV] = useState({
    name: emp?.name ?? "",
    departmentId: emp?.departmentId ?? "",
    position: emp?.position ?? "",
    phone: emp?.phone ?? "",
    startDate: emp?.startDate ?? "",
    baseSalary: emp?.baseSalary != null ? String(emp.baseSalary) : "",
    status: emp?.status ?? ("ACTIVE" as Emp["status"]),
  });
  const [pending, startTransition] = useTransition();
  const field = (k: keyof typeof v, label: string, props: React.ComponentProps<typeof Input> = {}) => (
    <div className="space-y-1.5">
      <Label htmlFor={`emp-${k}`}>{label}</Label>
      <Input id={`emp-${k}`} value={v[k]} onChange={(e) => setV({ ...v, [k]: e.target.value })} {...props} />
    </div>
  );
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{emp ? `${emp.code} · ${emp.name}` : t.hr.addEmployee}</DialogTitle>
        </DialogHeader>
        <div className="grid gap-3 sm:grid-cols-2">
          {field("name", t.hr.name)}
          <div className="space-y-1.5">
            <Label htmlFor="emp-dept">{t.hr.department}</Label>
            <select id="emp-dept" className={selectCls} value={v.departmentId} onChange={(e) => setV({ ...v, departmentId: e.target.value })}>
              <option value="">—</option>
              {departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>
          {field("position", t.hr.position)}
          {field("phone", t.hr.phone, { inputMode: "tel" })}
          {field("startDate", t.hr.startDate, { type: "date" })}
          {field("baseSalary", t.hr.salary, { inputMode: "decimal" })}
          {emp && (
            <div className="space-y-1.5">
              <Label htmlFor="emp-status">{t.hr.status}</Label>
              <select id="emp-status" className={selectCls} value={v.status} onChange={(e) => setV({ ...v, status: e.target.value as Emp["status"] })}>
                <option value="ACTIVE">{t.hr.ACTIVE}</option>
                <option value="RESIGNED">{t.hr.RESIGNED}</option>
              </select>
            </div>
          )}
        </div>
        <Button
          disabled={pending || !v.name.trim()}
          onClick={() =>
            startTransition(async () => {
              const res = await saveEmployee({ id: emp?.id, ...v, departmentId: v.departmentId || null, baseSalary: v.baseSalary || 0 });
              if (res.ok) {
                toast.success(`${t.saveSuccess} ${res.code ?? ""}`);
                onClose();
                router.refresh();
              } else toast.error(res.error);
            })
          }
        >
          {t.save}
        </Button>
      </DialogContent>
    </Dialog>
  );
}
