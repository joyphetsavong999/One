import { AppTitle } from "@/components/shell/app-title";
import { HelpButton } from "@/components/shell/help-button";
import { NotificationBell } from "@/components/shell/notification-bell";
import { ThemeToggle } from "@/components/shell/theme-toggle";
import { UserMenu } from "@/components/shell/user-menu";
import type { AppRole } from "@/types/next-auth";

/**
 * header ຂອງທຸກແອັບ: ຊ້າຍ = ຊື່ໜ້າ/ແອັບ · ຂວາ = ? (ຄູ່ມືແອັບນີ້) + ກະດິ່ງ (ແຈ້ງເຕືອນຂອງແອັບນີ້) + ປຸ່ມ dark/light + ໄອຄອນຜູ້ໃຊ້.
 * ໜ້າ launcher ບໍ່ໃຊ້ header ນີ້.
 */
export function AppHeader({
  name,
  login,
  role,
}: {
  name: string;
  /** ລະຫັດພະນັກງານ (ຫຼື username ຖ້າຍັງບໍ່ມີ) */
  login: string;
  role: AppRole;
}) {
  return (
    <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-2 border-b bg-background px-4">
      <AppTitle />
      <div className="flex shrink-0 items-center gap-1">
        <HelpButton />
        <NotificationBell />
        <ThemeToggle />
        <UserMenu name={name} login={login} role={role} />
      </div>
    </header>
  );
}
