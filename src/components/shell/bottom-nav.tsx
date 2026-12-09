"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LayoutGrid } from "lucide-react";
import { cn } from "@/lib/utils";
import { appForPath, appItemsFor, isActive } from "@/core/apps";
import { useT } from "@/core/i18n/client";
import type { Access } from "@/core/access/permissions";

/** ແຖບລຸ່ມໃນມືຖື: ເມນູຂອງແອັບປັດຈຸບັນ (ສູງສຸດ 4) + ປຸ່ມກັບ launcher */
export function BottomNav({ access }: { access: Access }) {
  const t = useT();
  const pathname = usePathname();
  const app = appForPath(pathname);
  const items = app ? appItemsFor(app, access).filter((i) => i.mobile).slice(0, 4) : [];

  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 flex border-t bg-background pb-[env(safe-area-inset-bottom)] md:hidden">
      {items.map((item) => {
        const active = isActive(item, pathname);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 py-2 text-[11px]",
              active ? "text-primary" : "text-muted-foreground"
            )}
          >
            <item.icon className="size-5" />
            {t.menu[item.labelKey]}
          </Link>
        );
      })}
      <Link
        href="/"
        className="flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 py-2 text-[11px] text-muted-foreground"
      >
        <LayoutGrid className="size-5" />
        {t.launcher.allApps}
      </Link>
    </nav>
  );
}
