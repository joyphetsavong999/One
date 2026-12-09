import { auth } from "@/core/auth/auth";
import { canApp } from "@/core/access/permissions";
import { getT } from "@/core/i18n/server";
import { listAccounts } from "@/modules/accounting/queries";
import { AccountsClient } from "@/modules/accounting/components/accounts-client";

export async function generateMetadata() {
  const t = await getT();
  return { title: `${t.menu.accounts} — ${t.appName}` };
}

export default async function AccountsPage() {
  const t = await getT();
  const session = await auth();
  const accounts = await listAccounts();
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">{t.menu.accounts}</h1>
      <AccountsClient accounts={accounts.map((a) => ({ ...a, type: a.type as string }))} canManage={canApp(session!.user.access, "accounting", "MANAGE")} />
    </div>
  );
}
