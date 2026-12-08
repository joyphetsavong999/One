"use server";

import { revalidatePath } from "next/cache";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "@/core/db/prisma";
import { audit } from "@/core/audit";
import { requireOwner, type ActionResult } from "@/core/access/guard";

const schema = z.object({ userId: z.string().min(1), password: z.string().min(6) });

/**
 * ປ່ຽນ / ຣີເຊັດລະຫັດຜ່ານ — ບ່ອນດຽວໃນລະບົບທີ່ປ່ຽນລະຫັດຜ່ານໄດ້ (ພະນັກງານປ່ຽນເອງບໍ່ໄດ້).
 * ຜູ້ໃຊ້ຄົນນັ້ນຈະຖືກອອກຈາກລະບົບທຸກເຄື່ອງ (ຍົກເວັ້ນປ່ຽນຂອງຕົນເອງ).
 */
export async function resetPassword(input: { userId: string; password: string }): Promise<ActionResult> {
  const session = await requireOwner();
  const parsed = schema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "ລະຫັດຜ່ານຢ່າງໜ້ອຍ 6 ຕົວ" };
  const { userId, password } = parsed.data;
  const self = userId === session.user.id;
  const passwordHash = await bcrypt.hash(password, 10);
  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: userId },
      data: { passwordHash, ...(self ? {} : { tokenVersion: { increment: 1 } }) },
    });
    // ບໍ່ບັນທຶກລະຫັດຜ່ານລົງ audit log
    await audit(tx, { userId: session.user.id, action: "access.password.reset", refType: "user", refId: userId });
  });
  revalidatePath("/access", "layout");
  return { ok: true };
}
