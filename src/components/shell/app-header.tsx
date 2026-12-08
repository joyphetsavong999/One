import { LogOut, UserRound } from "lucide-react";
import { logout } from "@/core/auth/actions";
import { Button } from "@/components/ui/button";
import { ChangePassword } from "@/components/shell/change-password";
import { LangSwitcher } from "@/components/shell/lang-switcher";
import { ThemeToggle } from "@/components/shell/theme-toggle";
import { getT } from "@/core/i18n/server";
import type { AppRole } from "@/types/next-auth";

export async function AppHeader({ name, role }: { name: string; role: AppRole }) {
  const t = await getT();
  const roleLabels: Record<AppRole, string> = {
    OWNER: t.user.roleOwner,
    ADMIN: t.user.roleAdmin,
    STAFF: t.user.roleStaff,
  };
  return (
    <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b bg-background px-4">
      <div className="flex items-center gap-2 text-sm">
        <UserRound className="size-4 text-muted-foreground" />
        <span className="font-medium">{name}</span>
        <span className="rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">
          {roleLabels[role]}
        </span>
      </div>
      <div className="flex items-center gap-1">
        <LangSwitcher />
        <ThemeToggle />
        <ChangePassword />
        <form action={logout}>
          <Button variant="ghost" size="sm" type="submit">
            <LogOut className="size-4" />
            <span className="hidden sm:inline">{t.logout}</span>
          </Button>
        </form>
      </div>
    </header>
  );
}
