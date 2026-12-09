"use server";

import { apiSend } from "@/core/api-client";
import type { AppKey } from "@/core/apps";

// ໂຕກາງ (BFF): ໝາຍແຈ້ງເຕືອນວ່າອ່ານແລ້ວ — api ແກ້ໄດ້ແຕ່ຂອງຜູ້ໃຊ້ຄົນນັ້ນ

/** ໝາຍວ່າອ່ານແລ້ວ 1 ລາຍການ (ຂອງຕົນເອງເທົ່ານັ້ນ) */
export async function markNotificationRead(id: string): Promise<void> {
  await apiSend("POST", `/notifications/${encodeURIComponent(id)}/read`);
}

/** ໝາຍວ່າອ່ານແລ້ວທັງໝົດ ໃນແອັບນັ້ນ */
export async function markAllNotificationsRead(app: AppKey): Promise<void> {
  await apiSend("POST", "/notifications/read-all", { app });
}
