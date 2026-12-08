import { AppTitle } from "@/components/shell/app-title";
import { ThemeToggle } from "@/components/shell/theme-toggle";
import { UserMenu } from "@/components/shell/user-menu";
import type { AppRole } from "@/types/next-auth";

/**
 * header ຂອງທຸກແອັບ: ຊ້າຍ = ຊື່ໜ້າ/ແອັບ · ຂວາ = ປຸ່ມ dark/light + ໄອຄອນຜູ້ໃຊ້.
 * (ກະດິ່ງແຈ້ງເຕືອນ ຈະເພີ່ມໃນໄລຍະ 0b-6). ໜ້າ launcher ບໍ່ໃຊ້ header ນີ້.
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
        <ThemeToggle />
        <UserMenu name={name} login={login} role={role} />
      </div>
    </header>
  );
}
