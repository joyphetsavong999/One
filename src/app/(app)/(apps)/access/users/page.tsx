import { auth } from "@/core/auth/auth";
import { getT } from "@/core/i18n/server";
import { listRoles, listUsers } from "@/modules/access/queries";
import { UsersClient } from "@/modules/access/components/users-client";

export async function generateMetadata() {
  const t = await getT();
  return { title: `${t.menu.users} — ${t.appName}` };
}

export default async function UsersPage() {
  const [t, session, users, roles] = await Promise.all([getT(), auth(), listUsers(), listRoles()]);
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">{t.menu.users}</h1>
      <UsersClient
        users={users}
        roles={roles.map((r) => ({ id: r.id, name: r.name }))}
        canEdit={session!.user.access.owner}
        currentUserId={session!.user.id}
      />
    </div>
  );
}
