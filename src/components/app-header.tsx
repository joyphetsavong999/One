import { LogOut, UserRound } from "lucide-react";
import { logout } from "@/actions/auth";
import { Button } from "@/components/ui/button";
import { ChangePassword } from "@/components/change-password";
import { ThemeToggle } from "@/components/theme-toggle";
import { t } from "@/lib/i18n/lo";
import type { AppRole } from "@/types/next-auth";

const ROLE_LABELS: Record<AppRole, string> = {
  OWNER: t.user.roleOwner,
  ADMIN: t.user.roleAdmin,
  STAFF: t.user.roleStaff,
};

export function AppHeader({ name, role }: { name: string; role: AppRole }) {
  return (
    <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b bg-background px-4">
      <div className="flex items-center gap-2 text-sm">
        <UserRound className="size-4 text-muted-foreground" />
        <span className="font-medium">{name}</span>
        <span className="rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">
          {ROLE_LABELS[role]}
        </span>
      </div>
      <div className="flex items-center gap-1">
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
