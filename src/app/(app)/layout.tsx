import { redirect } from "next/navigation";
import { auth } from "@/core/auth/auth";

// ທຸກໜ້າໃນກຸ່ມ (app) ຕ້ອງ login. layout ຂອງແອັບ (sidebar + header) ຢູ່ (apps)/layout.tsx
export default async function AuthLayout({ children }: { children: React.ReactNode }) {
  const session = await auth();
  if (!session?.user) redirect("/login");
  return <>{children}</>;
}
