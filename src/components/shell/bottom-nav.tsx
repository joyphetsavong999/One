"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu } from "lucide-react";
import { useState } from "react";
import { cn } from "@/lib/utils";
import { navGroupsForRole, navItemsForRole } from "@/core/nav";
import { useT } from "@/core/i18n/client";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import type { AppRole } from "@/types/next-auth";

export function BottomNav({ role }: { role: AppRole }) {
  const t = useT();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const mainItems = navItemsForRole(role).filter((i) => i.mobile);
  const moreGroups = navGroupsForRole(role)
    .map((g) => ({ ...g, items: g.items.filter((i) => !i.mobile) }))
    .filter((g) => g.items.length > 0);

  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 flex border-t bg-background pb-[env(safe-area-inset-bottom)] md:hidden">
      {mainItems.map((item) => {
        const active =
          pathname === item.href || pathname.startsWith(item.href + "/");
        return (
          <Link
            key={item.href}
            href={item.href}
            className={cn(
              "flex flex-1 flex-col items-center gap-0.5 py-2 text-[11px]",
              active ? "text-primary" : "text-muted-foreground"
            )}
          >
            <item.icon className="size-5" />
            {t.menu[item.labelKey]}
          </Link>
        );
      })}
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetTrigger className="flex flex-1 flex-col items-center gap-0.5 py-2 text-[11px] text-muted-foreground">
          <Menu className="size-5" />
          {t.all}
        </SheetTrigger>
        <SheetContent side="bottom" className="pb-[env(safe-area-inset-bottom)]">
          <SheetHeader>
            <SheetTitle>{t.appName}</SheetTitle>
          </SheetHeader>
          <div className="max-h-[60dvh] space-y-3 overflow-y-auto p-4 pt-0">
            {moreGroups.map((group) => (
              <div key={group.labelKey}>
                <div className="pb-1.5 text-[11px] font-medium tracking-wide text-muted-foreground">
                  {t.menu[group.labelKey]}
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {group.items.map((item) => {
                    const active =
                      pathname === item.href ||
                      pathname.startsWith(item.href + "/");
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        onClick={() => setOpen(false)}
                        className={cn(
                          "flex flex-col items-center gap-1 rounded-lg border p-3 text-xs",
                          active
                            ? "border-primary bg-primary/5 text-primary"
                            : "text-muted-foreground"
                        )}
                      >
                        <item.icon className="size-5" />
                        {t.menu[item.labelKey]}
                      </Link>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </SheetContent>
      </Sheet>
    </nav>
  );
}
