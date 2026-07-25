import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { serialize } from "@/lib/serialize";
import { getT } from "@/lib/i18n/server";
import { CustomersClient } from "./customers-client";

export async function generateMetadata() {
  const t = await getT();
  return { title: `${t.menu.customers} — ${t.appName}` };
}

export default async function CustomersPage() {
  const t = await getT();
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
