import { auth } from "@/core/auth/auth";
import { getT } from "@/core/i18n/server";
import { listUsers } from "@/modules/access/queries";
import { PasswordsClient } from "@/modules/access/components/passwords-client";
import { ReadOnlyNote } from "@/modules/access/components/read-only-note";

export async function generateMetadata() {
  const t = await getT();
  return { title: `${t.menu.passwords} — ${t.appName}` };
}

export default async function PasswordsPage() {
  const [t, session, users] = await Promise.all([getT(), auth(), listUsers()]);
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">{t.menu.passwords}</h1>
      {session!.user.access.owner ? (
        <PasswordsClient users={users.map((u) => ({ id: u.id, name: u.name, code: u.code }))} />
      ) : (
        <ReadOnlyNote />
      )}
    </div>
  );
}
