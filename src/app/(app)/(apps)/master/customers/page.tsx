import { auth } from "@/core/auth/auth";
import { canApp } from "@/core/access/permissions";
import { prisma } from "@/core/db/prisma";
import { serialize } from "@/core/db/serialize";
import { getT } from "@/core/i18n/server";
import { CustomersClient } from "@/modules/master/components/customers-client";

export async function generateMetadata() {
  const t = await getT();
  return { title: `${t.menu.customers} — ${t.appName}` };
}

export default async function CustomersPage() {
  const t = await getT();
  const session = await auth();
  const canDelete =
    canApp(session!.user.access, "master", "MANAGE");
  const customers = await prisma.customer.findMany({
    where: { isActive: true },
    orderBy: { name: "asc" },
  });
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">{t.menu.customers}</h1>
      <CustomersClient customers={serialize(customers)} canDelete={canDelete} />
    </div>
  );
}
