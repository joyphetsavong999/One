"use client";

import { usePathname } from "next/navigation";
import { appForPath, isActive } from "@/core/apps";
import { useT } from "@/core/i18n/client";

/** ຊື່ໜ້າໃນ header: ມືຖື = ໄອຄອນ + ຊື່ແອັບ (ບໍ່ມີ sidebar) · desktop = ຊື່ເມນູປັດຈຸບັນ */
export function AppTitle() {
  const pathname = usePathname();
  const t = useT();
  const app = appForPath(pathname);
  if (!app) return null;
  const item = app.items.find((i) => isActive(i, pathname));

  return (
    <div className="flex min-w-0 items-center gap-2">
      <span
        className="flex size-8 shrink-0 items-center justify-center rounded-lg text-white md:hidden"
        style={{ backgroundColor: app.color }}
      >
        <app.icon className="size-4" aria-hidden />
      </span>
      <span className="truncate font-semibold md:hidden">{t.apps[app.key]}</span>
      {item && (
        <span className="hidden truncate font-semibold md:inline">{t.menu[item.labelKey]}</span>
      )}
    </div>
  );
}
