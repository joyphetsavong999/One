"use client";

import { Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { Button } from "@/components/ui/button";
import { useT } from "@/core/i18n/client";

/** ປຸ່ມສະຫຼັບໂໝດມືດ/ແຈ້ງ — ສະຫຼັບໄອຄອນດ້ວຍ CSS ກັນ hydration mismatch */
export function ThemeToggle() {
  const t = useT();
  const { resolvedTheme, setTheme } = useTheme();
  return (
    <Button
      variant="ghost"
      size="icon-lg"
      className="size-10"
      aria-label={t.shell.themeToggle}
      title={t.shell.themeToggle}
      onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
    >
      <Moon className="size-5 dark:hidden" />
      <Sun className="hidden size-5 dark:block" />
    </Button>
  );
}
