"use server";

import bcrypt from "bcryptjs";
import { AuthError } from "next-auth";
import { z } from "zod";
import { signIn, signOut } from "@/core/auth/auth";
import { prisma } from "@/core/db/prisma";
import { requireRole, type ActionResult } from "@/core/access/guard";
import { t } from "@/core/i18n/lo";

export async function authenticate(
  _prevState: string | undefined,
  formData: FormData
): Promise<string | undefined> {
  try {
    await signIn("credentials", {
      username: formData.get("username"),
      password: formData.get("password"),
      redirectTo: "/dashboard",
    });
  } catch (error) {
    if (error instanceof AuthError) {
      return t.loginError;
    }
    throw error; // NEXT_REDIRECT ต้องปล่อยผ่าน
  }
}

export async function logout() {
  await signOut({ redirectTo: "/login" });
}

const passwordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(6),
});

/** เปลี่ยนรหัสผ่านของตัวเอง — ทุก role ใช้ได้ ต้องยืนยันรหัสเดิม */
export async function changeOwnPassword(input: {
  currentPassword: string;
  newPassword: string;
}): Promise<ActionResult> {
  const session = await requireRole();
  const parsed = passwordSchema.safeParse(input);
  if (!parsed.success)
    return { ok: false, error: "ລະຫັດຜ່ານໃໝ່ຕ້ອງຢ່າງໜ້ອຍ 6 ຕົວ" };

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
  });
  if (!user) return { ok: false, error: "ບໍ່ພົບຜູ້ໃຊ້" };

  const valid = await bcrypt.compare(
    parsed.data.currentPassword,
    user.passwordHash
  );
  if (!valid) return { ok: false, error: "ລະຫັດຜ່ານປັດຈຸບັນບໍ່ຖືກຕ້ອງ" };

  await prisma.user.update({
    where: { id: user.id },
    data: { passwordHash: await bcrypt.hash(parsed.data.newPassword, 10) },
  });
  return { ok: true };
}
