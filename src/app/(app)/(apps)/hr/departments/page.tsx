import { auth } from "@/core/auth/auth";
import { canApp } from "@/core/access/permissions";
import { getT } from "@/core/i18n/server";
import { listDepartments } from "@/modules/hr/queries";
import { DepartmentsClient } from "@/modules/hr/components/departments-client";

export async function generateMetadata() {
  const t = await getT();
  return { title: `${t.menu.departments} — ${t.appName}` };
}

export default async function DepartmentsPage() {
  const t = await getT();
  const session = await auth();
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">{t.menu.departments}</h1>
      <DepartmentsClient departments={await listDepartments()} canManage={canApp(session!.user.access, "hr", "MANAGE")} />
    </div>
  );
}
