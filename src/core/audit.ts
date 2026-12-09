import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/core/db/prisma";

type Db = Prisma.TransactionClient | typeof prisma;

/**
 * ບັນທຶກການປ່ຽນແປງສຳຄັນລົງ audit_logs: ໃຜ (userId), ເຮັດຫຍັງ (action), ກັບຫຍັງ (refType/refId).
 * ເອີ້ນໃນ transaction ດຽວກັນກັບການປ່ຽນແປງ ເພື່ອບໍ່ໃຫ້ມີການປ່ຽນແປງທີ່ບໍ່ຖືກບັນທຶກ.
 * ຫ້າມໃສ່ລະຫັດຜ່ານ ຫຼືຂໍ້ມູນລັບໃນ detail.
 */
export async function audit(
  db: Db,
  entry: {
    userId: string | null;
    action: string; // ເຊັ່ນ "access.user.save", "access.password.reset"
    refType?: string;
    refId?: string;
    detail?: Prisma.InputJsonValue;
  }
) {
  await db.auditLog.create({
    data: {
      userId: entry.userId,
      action: entry.action,
      refType: entry.refType ?? null,
      refId: entry.refId ?? null,
      detail: entry.detail,
    },
  });
}
