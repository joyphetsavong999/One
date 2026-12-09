"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { CircleHelp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { appForPath } from "@/core/apps";
import { useT } from "@/core/i18n/client";

/** ປຸ່ມ "?" ໃນ header: ເປີດຄູ່ມືຂອງແອັບທີ່ກຳລັງໃຊ້ */
export function HelpButton() {
  const t = useT();
  const app = appForPath(usePathname());
  if (!app || app.key === "manual") return null;
  return (
    <Button asChild variant="ghost" size="icon" aria-label={t.man.help} title={t.man.help}>
      <Link href={`/manual/${app.key}`}>
        <CircleHelp className="size-5" />
      </Link>
    </Button>
  );
}
