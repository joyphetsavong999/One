"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { PanelLeftClose, PanelLeftOpen, Warehouse } from "lucide-react";
import { cn } from "@/lib/utils";
import { navGroupsForRole } from "@/lib/nav";
import { ShopLogo } from "@/components/shop-logo";
import { Button } from "@/components/ui/button";
import { useT } from "@/lib/i18n/client";
import type { AppRole } from "@/types/next-auth";

export function AppSidebar({ role }: { role: AppRole }) {
  const pathname = usePathname();
  const groups = navGroupsForRole(role);
  const t = useT();

  // ໜ້າຂາຍ (POS) → ຫຍໍ້ເມນູອັດຕະໂນມັດ ໃຫ້ພື້ນທີ່ສິນຄ້າກວ້າງຂຶ້ນ
  const isPos = pathname.startsWith("/pos");
  // override ສະເພາະ path ປັດຈຸບັນ (ກົດເອງ) — ປ່ຽນໜ້າແລ້ວກັບໄປໃຊ້ຄ່າເລີ່ມຕົ້ນ (ບໍ່ໃຊ້ effect)
  const [override, setOverride] = useState<{
    path: string;
    collapsed: boolean;
  } | null>(null);
  const collapsed = override?.path === pathname ? override.collapsed : isPos;
  const toggle = () => setOverride({ path: pathname, collapsed: !collapsed });

  if (collapsed) {
    return (
      <aside className="hidden w-14 shrink-0 flex-col items-center gap-2 border-r bg-sidebar py-3 md:flex">
        <ShopLogo
          className="size-8 shrink-0 rounded object-contain"
          fallback={<Warehouse className="size-5" />}
        />
        <Button
          variant="ghost"
          size="icon"
          onClick={toggle}
          aria-label={t.menu.groupMain}
          title={t.appName}
        >
          <PanelLeftOpen className="size-5" />
        </Button>
        {/* icon-only rail — ຍັງກົດໄປໜ້າອື່ນໄດ້ (ບໍ່ຫາຍ) */}
        <nav className="flex flex-1 flex-col items-center gap-1 overflow-y-auto">
          {groups.map((group, gi) => (
            <div key={group.labelKey} className="flex flex-col items-center gap-1">
              {gi > 0 && <div className="my-1 h-px w-6 bg-border" />}
              {group.items.map((item) => {
                const active =
                  pathname === item.href || pathname.startsWith(item.href + "/");
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    title={t.menu[item.labelKey]}
                    aria-label={t.menu[item.labelKey]}
                    className={cn(
                      "flex size-9 items-center justify-center rounded-full transition-colors",
                      active
                        ? "bg-primary/10 text-primary"
                        : "text-sidebar-foreground hover:bg-sidebar-accent"
                    )}
                  >
                    <item.icon className="size-5 shrink-0" />
                  </Link>
                );
              })}
            </div>
          ))}
        </nav>
      </aside>
    );
  }

  return (
    <aside className="hidden w-60 shrink-0 border-r bg-sidebar md:flex md:flex-col">
      <div className="flex h-14 items-center gap-2 border-b px-4 font-semibold">
        <ShopLogo
          className="size-7 shrink-0 rounded object-contain"
          fallback={<Warehouse className="size-5" />}
        />
        <span className="truncate">{t.appName}</span>
        <Button
          variant="ghost"
          size="icon-sm"
          className="ml-auto shrink-0"
          onClick={toggle}
          aria-label={t.menu.groupMain}
        >
          <PanelLeftClose className="size-4" />
        </Button>
      </div>
      <nav className="flex-1 overflow-y-auto px-3 py-2">
        {groups.map((group) => (
          <div key={group.labelKey} className="mb-2">
            <div className="px-3 pb-1 pt-3 text-[11px] font-medium tracking-wide text-muted-foreground">
              {t.menu[group.labelKey]}
            </div>
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const active =
                  pathname === item.href || pathname.startsWith(item.href + "/");
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={cn(
                      "flex items-center gap-3 rounded-full px-3 py-2 text-sm transition-colors",
                      active
                        ? "bg-primary/10 font-medium text-primary"
                        : "text-sidebar-foreground hover:bg-sidebar-accent"
                    )}
                  >
                    <item.icon className="size-4 shrink-0" />
                    <span className="truncate">{t.menu[item.labelKey]}</span>
                    {active && (
                      <span className="ml-auto size-1.5 shrink-0 rounded-full bg-primary" />
                    )}
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </nav>
    </aside>
  );
}
