import { prisma } from "@/core/db/prisma";
import { getT } from "@/core/i18n/server";
import { UsersClient } from "@/modules/access/components/users-client";

export async function generateMetadata() {
  const t = await getT();
  return { title: `${t.menu.users} — ${t.appName}` };
}

export default async function UsersPage() {
  const t = await getT();
  const users = await prisma.user.findMany({
    select: {
      id: true,
      username: true,
      name: true,
      role: true,
      isActive: true,
    },
    orderBy: { createdAt: "asc" },
  });
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">{t.menu.users}</h1>
      <UsersClient users={users} />
    </div>
  );
}
