import Link from "next/link";
import { notFound } from "next/navigation";
import { auth } from "@/core/auth/auth";
import { canApp } from "@/core/access/permissions";
import { serialize } from "@/core/db/serialize";
import { getT } from "@/core/i18n/server";
import { getStockCount } from "@/modules/warehouse/queries";
import { CountSheet } from "@/modules/warehouse/components/count-sheet";

export async function generateMetadata() {
  const t = await getT();
  return { title: `${t.stockExtra.countTitle} — ${t.appName}` };
}

export default async function CountPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [t, session, count] = await Promise.all([getT(), auth(), getStockCount(id)]);
  if (!count) notFound();
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <Link href="/warehouse/counts" className="text-sm text-muted-foreground hover:underline">
          {t.stockExtra.countTitle}
        </Link>
        <span className="text-muted-foreground">/</span>
        <h1 className="font-mono text-xl font-bold">{count.code}</h1>
      </div>
      <CountSheet count={serialize(count)} canManage={canApp(session!.user.access, "warehouse", "MANAGE")} />
    </div>
  );
}
