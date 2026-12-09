import { auth } from "@/core/auth/auth";
import { getT } from "@/core/i18n/server";
import { getUserAccessDetail, listUsers } from "@/modules/access/queries";
import { UserAccessClient } from "@/modules/access/components/user-access-client";

export async function generateMetadata() {
  const t = await getT();
  return { title: `${t.menu.userAccess} — ${t.appName}` };
}

export default async function UserAccessPage({ searchParams }: { searchParams: Promise<{ user?: string }> }) {
  const { user } = await searchParams;
  const [t, session, users] = await Promise.all([getT(), auth(), listUsers()]);
  const userId = user && users.some((u) => u.id === user) ? user : null;
  const detail = userId ? await getUserAccessDetail(userId) : null;
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">{t.menu.userAccess}</h1>
      <UserAccessClient
        // key: ໂຫຼດຄ່າໃໝ່ເມື່ອປ່ຽນຜູ້ໃຊ້
        key={userId ?? "none"}
        users={users.map((u) => ({ id: u.id, name: u.name, code: u.code, isOwner: u.isOwner }))}
        userId={userId}
        detail={detail}
        canEdit={session!.user.access.owner}
      />
    </div>
  );
}
