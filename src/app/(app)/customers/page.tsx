import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { serialize } from "@/lib/serialize";
import { t } from "@/lib/i18n/lo";
import { CustomersClient } from "./customers-client";

export const metadata = { title: `${t.menu.customers} — ${t.appName}` };

export default async function CustomersPage() {
  const session = await auth();
  const canDelete =
    session?.user.role === "OWNER" || session?.user.role === "ADMIN";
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
