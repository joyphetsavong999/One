import Link from "next/link";
import { Warehouse } from "lucide-react";
import { auth } from "@/core/auth/auth";
import { appEntryHref, appsFor } from "@/core/apps";
import { getT } from "@/core/i18n/server";
import { getSettings } from "@/core/settings";
import { prisma } from "@/core/db/prisma";
import { ShopLogo } from "@/components/shared/shop-logo";
import { getAppCounts } from "@/modules/exec/queries";

const COUNT_LABEL = {
  retail: "countRetail",
  wholesale: "countWholesale",
  purchasing: "countPurchasing",
  warehouse: "countWarehouse",
  delivery: "countDelivery",
  hr: "countHr",
} as const;

// App Launcher: ກ່ອງແອັບໃຫຍ່ ສະແດງສະເພາະແອັບທີ່ຜູ້ໃຊ້ມີສິດ.
// header ມີແຕ່ໂລໂກ້ + ຊື່ຮ້ານ (ກະດິ່ງ, dark/light, ເມນູຜູ້ໃຊ້ ຢູ່ໃນ header ຂອງແຕ່ລະແອັບ)
export default async function LauncherPage() {
  const session = await auth();
  const { id: userId, name, access } = session!.user;
  const [t, settings, unreadByApp] = await Promise.all([
    getT(),
    getSettings(),
    prisma.notification.groupBy({ by: ["app"], where: { userId, readAt: null }, _count: true }),
  ]);
  const unread = new Map(unreadByApp.map((r) => [r.app, r._count]));
  const apps = appsFor(access);
  const counts = await getAppCounts(apps.map((a) => a.key));

  return (
    <div className="min-h-screen bg-background">
      <header className="flex h-14 items-center gap-2 border-b bg-sidebar px-4 font-semibold">
        <ShopLogo
          className="size-8 shrink-0 rounded object-contain"
          fallback={
            <span className="flex size-8 items-center justify-center rounded bg-primary text-primary-foreground">
              <Warehouse className="size-5" />
            </span>
          }
        />
        <span className="truncate">{settings.shop_name || t.appName}</span>
      </header>

      <main className="mx-auto w-full max-w-6xl px-4 py-8">
        <h1 className="text-2xl font-bold">{t.launcher.greeting.replace("{name}", name)}</h1>
        <p className="mt-1 text-muted-foreground">{t.launcher.subtitle}</p>

        <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
          {apps.map((app) => {
            const href = appEntryHref(app, access) ?? app.href;
            return (
              <Link
                key={app.key}
                href={href}
                className="flex min-h-36 flex-col items-start gap-3 rounded-xl border bg-card p-4 text-card-foreground transition-colors hover:border-primary hover:bg-primary/5 focus-visible:outline-2 focus-visible:outline-primary"
              >
                <span
                  className="flex size-12 items-center justify-center rounded-lg text-white"
                  style={{ backgroundColor: app.color }}
                >
                  <app.icon className="size-6" aria-hidden />
                </span>
                <span className="text-base font-semibold">{t.apps[app.key]}</span>
                {app.key in COUNT_LABEL && (counts[app.key as keyof typeof COUNT_LABEL] ?? 0) > 0 && (
                  <span className="text-sm text-muted-foreground">
                    {t.launcher[COUNT_LABEL[app.key as keyof typeof COUNT_LABEL]].replace(
                      "{n}",
                      String(counts[app.key as keyof typeof COUNT_LABEL])
                    )}
                  </span>
                )}
                {(unread.get(app.key) ?? 0) > 0 && (
                  <span className="rounded-full bg-destructive px-2 py-0.5 text-xs font-semibold text-white">
                    {t.notify.unreadBadge.replace("{n}", String(unread.get(app.key)))}
                  </span>
                )}
                {!app.ready && (
                  <span className="mt-auto rounded-full border px-2 py-0.5 text-xs text-muted-foreground">
                    {t.launcher.comingSoonPhase.replace("{phase}", String(app.phase))}
                  </span>
                )}
              </Link>
            );
          })}
        </div>
      </main>
    </div>
  );
}
