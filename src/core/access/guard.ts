import { auth } from "@/core/auth/auth";
import type { AppRole } from "@/types/next-auth";

/** ใช้ใน server action — คืน session ถ้ามีสิทธิ์ ไม่งั้น throw */
export async function requireRole(...roles: AppRole[]) {
  const session = await auth();
  if (!session?.user) throw new Error("UNAUTHORIZED");
  if (roles.length > 0 && !roles.includes(session.user.role)) {
    throw new Error("FORBIDDEN");
  }
  return session;
}

export type ActionResult = { ok: true } | { ok: false; error: string };
