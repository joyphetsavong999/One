import { auth } from "@/core/auth/auth";
import { AppHeader } from "@/components/shell/app-header";
import { AppSidebar } from "@/components/shell/app-sidebar";
import { BottomNav } from "@/components/shell/bottom-nav";

// ກອບຂອງທຸກແອັບ: sidebar ຂອງແອັບ + header + bottom nav (ແອັບປັດຈຸບັນ ຫາຈາກ URL)
export default async function AppFrameLayout({ children }: { children: React.ReactNode }) {
  const session = await auth();
  // (app)/layout.tsx ກວດ login ແລ້ວ — ບ່ອນນີ້ເອົາແຕ່ຂໍ້ມູນຜູ້ໃຊ້
  const { name, username, employeeCode, role, access } = session!.user;

  return (
    <div className="flex min-h-screen w-full">
      {/* ເວລາພິມໜ້າໃນແອັບ (ລາຍງານ, ໃບຈັດເຄື່ອງ) ພິມແຕ່ເນື້ອໃນ */}
      <div className="contents print:hidden">
        <AppSidebar access={access} />
      </div>
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="contents print:hidden">
          <AppHeader name={name} login={employeeCode ?? username} role={role} />
        </div>
        <main className="flex-1 p-4 pb-20 md:pb-4 print:p-0">{children}</main>
      </div>
      <div className="contents print:hidden">
        <BottomNav access={access} />
      </div>
    </div>
  );
}
