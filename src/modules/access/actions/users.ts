"use server";

import { revalidatePath } from "next/cache";
import type { ActionResult } from "@/core/access/guard";
import { apiSend } from "@/core/api-client";
import type { UserInput } from "@one/domain/access/schemas";

// ໂຕກາງ (BFF): logic ຢູ່ api/src/access/users.service.ts (ເຈົ້າຂອງຮ້ານເທົ່ານັ້ນ)

async function done(p: Promise<ActionResult>): Promise<ActionResult> {
  const r = await p;
  if (r.ok) revalidatePath("/access", "layout");
  return r;
}

const id = (s: string) => encodeURIComponent(s);

/** ສ້າງ / ແກ້ໄຂຜູ້ໃຊ້ (ຜູ້ໃຊ້ໃໝ່ໄດ້ລະຫັດພະນັກງານອັດຕະໂນມັດ) */
export async function saveUser(input: UserInput): Promise<ActionResult> {
  return done(apiSend("PUT", "/access/users", input));
}

/** ລຶບຜູ້ໃຊ້ (ຖ້າມີປະຫວັດການຂາຍ → ປິດບັນຊີແທນ) */
export async function deleteUser(userId: string): Promise<ActionResult> {
  return done(apiSend("DELETE", `/access/users/${id(userId)}`));
}

/** ບັງຄັບອອກຈາກລະບົບທຸກເຄື່ອງ */
export async function forceLogout(userId: string): Promise<ActionResult> {
  return done(apiSend("POST", `/access/users/${id(userId)}/force-logout`));
}
