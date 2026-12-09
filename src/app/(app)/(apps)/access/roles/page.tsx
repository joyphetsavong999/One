import { auth } from "@/core/auth/auth";
import { getT } from "@/core/i18n/server";
import { listRoles } from "@/modules/access/queries";
import { RolesClient } from "@/modules/access/components/roles-client";

export async function generateMetadata() {
  const t = await getT();
  return { title: `${t.menu.accessRoles} — ${t.appName}` };
}

export default async function RolesPage() {
  const [t, session, roles] = await Promise.all([getT(), auth(), listRoles()]);
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">{t.menu.accessRoles}</h1>
      <RolesClient roles={roles} canEdit={session!.user.access.owner} />
    </div>
  );
}
