"use server";

import type { ActionResult } from "@/core/access/guard";
import { apiGet, apiSend } from "@/core/api-client";
import type { Serialized } from "@/core/db/serialize";
import type { HeldBillRows, HoldBillInput, HoldResult, ResumeResult } from "@one/domain/retail/held";

// ໂຕກາງ (BFF): logic ຢູ່ api/src/retail/held.service.ts
// ບໍ່ revalidate — ບິນທີ່ພັກບໍ່ປ່ຽນຂໍ້ມູນສິນຄ້າ / ສະຕັອກ (ຈຳນວນເທິງປຸ່ມ POS ນັບຢູ່ client)

/** ລາຍການບິນທີ່ພັກ (ທຸກແຄຊເຊຍ) — ໂຫຼດໃໝ່ທຸກເທື່ອທີ່ເປີດ dialog */
export async function listHeldBills(): Promise<Serialized<HeldBillRows>> {
  return apiGet<Serialized<HeldBillRows>>("/retail/held");
}

/** ພັກກະຕ່າປັດຈຸບັນ (ຕ້ອງມີກະເປີດ) */
export async function holdBill(input: HoldBillInput): Promise<HoldResult> {
  return apiSend<HoldResult>("POST", "/retail/held", input);
}

/** ເອີ້ນຄືນ: ໄດ້ກະຕ່າ ແລະບິນທີ່ພັກຖືກລຶບ (2 ເຄື່ອງກົດພ້ອມກັນ → ໄດ້ເຄື່ອງດຽວ) */
export async function resumeHeldBill(id: string): Promise<ResumeResult> {
  return apiSend<ResumeResult>("POST", `/retail/held/${encodeURIComponent(id)}/resume`);
}

/** ລຶບບິນທີ່ພັກ: ຄົນທີ່ພັກ ຫຼືຜູ້ຈັດການ */
export async function discardHeldBill(id: string): Promise<ActionResult> {
  return apiSend<ActionResult>("POST", `/retail/held/${encodeURIComponent(id)}/discard`);
}
