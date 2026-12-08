"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LayoutGrid } from "lucide-react";
import { cn } from "@/lib/utils";
import { appForPath, appItemsFor, isActive } from "@/core/apps";
import { useT } from "@/core/i18n/client";
import type { Access } from "@/core/access/permissions";

/** sidebar ຂອງແອັບປັດຈຸບັນ (ຫາຈາກ URL): ປຸ່ມກັບ launcher + ເມນູຂອງແອັບ (ມີໄອຄອນທຸກລາຍການ) */
export function AppSidebar({ access }: { access: Access }) {
  const pathname = usePathname();
  const t = useT();
  const app = appForPath(pathname);
  if (!app) return null;
  const items = appItemsFor(app, access);

  // ໜ້າຂາຍ (POS) → ຫຍໍ້ເມນູເປັນແຖບໄອຄອນ ໃຫ້ພື້ນທີ່ສິນຄ້າກວ້າງຂຶ້ນ (ອັດຕະໂນມັດ)
  const collapsed = pathname === "/retail/pos" || pathname.startsWith("/retail/pos/");

  if (collapsed) {
    return (
      <aside className="hidden w-14 shrink-0 flex-col items-center gap-2 border-r bg-sidebar py-3 md:flex">
        <Link
          href="/"
          title={t.launcher.allApps}
          aria-label={t.launcher.allApps}
          className="flex size-9 items-center justify-center rounded-full text-sidebar-foreground hover:bg-sidebar-accent"
        >
          <LayoutGrid className="size-5" />
        </Link>
        <div className="my-1 h-px w-6 bg-border" />
        <nav className="flex flex-1 flex-col items-center gap-1 overflow-y-auto" aria-label={t.apps[app.key]}>
          {items.map((item) => {
            const active = isActive(item, pathname);
            return (
              <Link
                key={item.href}
                href={item.href}
                title={t.menu[item.labelKey]}
                aria-label={t.menu[item.labelKey]}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex size-9 items-center justify-center rounded-full transition-colors",
                  active ? "bg-primary/10 text-primary" : "text-sidebar-foreground hover:bg-sidebar-accent"
                )}
              >
                <item.icon className="size-5 shrink-0" />
              </Link>
            );
          })}
        </nav>
      </aside>
    );
  }

  return (
    <aside className="hidden w-60 shrink-0 border-r bg-sidebar md:flex md:flex-col">
      <Link
        href="/"
        className="flex h-14 items-center gap-2 border-b px-4 text-sm text-sidebar-foreground hover:bg-sidebar-accent"
      >
        <LayoutGrid className="size-4 shrink-0" />
        <span className="truncate">{t.launcher.allApps}</span>
      </Link>
      <div className="flex items-center gap-2 px-4 pb-2 pt-4">
        <span
          className="flex size-8 shrink-0 items-center justify-center rounded-lg text-white"
          style={{ backgroundColor: app.color }}
        >
          <app.icon className="size-4" aria-hidden />
        </span>
        <span className="truncate font-semibold">{t.apps[app.key]}</span>
      </div>
      <nav className="flex-1 space-y-0.5 overflow-y-auto px-3 py-2" aria-label={t.apps[app.key]}>
        {items.map((item) => {
          const active = isActive(item, pathname);
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex items-center gap-3 rounded-full px-3 py-2 text-sm transition-colors",
                active
                  ? "bg-primary/10 font-medium text-primary"
                  : "text-sidebar-foreground hover:bg-sidebar-accent"
              )}
            >
              <item.icon className="size-4 shrink-0" />
              <span className="truncate">{t.menu[item.labelKey]}</span>
              {active && <span className="ml-auto size-1.5 shrink-0 rounded-full bg-primary" />}
            </Link>
          );
        })}
      </nav>
    </aside>
  );
}
