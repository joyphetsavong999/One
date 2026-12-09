import { auth } from "@/core/auth/auth";
import { canApp } from "@/core/access/permissions";
import { getT } from "@/core/i18n/server";
import { listDepartments, listEmployees } from "@/modules/hr/queries";
import { EmployeesClient } from "@/modules/hr/components/employees-client";

export async function generateMetadata() {
  const t = await getT();
  return { title: `${t.menu.employees} — ${t.appName}` };
}

export default async function EmployeesPage() {
  const t = await getT();
  const session = await auth();
  const canManage = canApp(session!.user.access, "hr", "MANAGE");
  const [employees, departments] = await Promise.all([listEmployees(canManage), listDepartments()]);
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">{t.menu.employees}</h1>
      <EmployeesClient employees={employees} departments={departments} canManage={canManage} />
    </div>
  );
}
