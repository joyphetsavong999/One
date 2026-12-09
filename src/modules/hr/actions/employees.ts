"use server";

import { revalidatePath } from "next/cache";
import type { ActionResult } from "@/core/access/guard";
import { apiSend } from "@/core/api-client";
import type { DepartmentInput, EmployeeInput } from "@one/domain/hr/schemas";

// ໂຕກາງ (BFF): logic ຢູ່ api/src/hr/employees.service.ts

async function done<T extends ActionResult>(p: Promise<T>): Promise<T> {
  const r = await p;
  if (r.ok) {
    revalidatePath("/hr", "layout");
    revalidatePath("/access", "layout");
  }
  return r;
}

/** ເພີ່ມ / ແກ້ໄຂພະນັກງານ (MANAGE). ພະນັກງານໃໝ່ໄດ້ລະຫັດ E-nnn + ບັນຊີ login. ລາອອກ → ບັງຄັບອອກຈາກລະບົບ */
export async function saveEmployee(input: EmployeeInput): Promise<ActionResult & { code?: string }> {
  return done(apiSend<ActionResult & { code?: string }>("PUT", "/hr/employees", input));
}

export async function saveDepartment(input: DepartmentInput): Promise<ActionResult> {
  return done(apiSend<ActionResult>("PUT", "/hr/departments", input));
}

export async function deleteDepartment(id: string): Promise<ActionResult> {
  return done(apiSend<ActionResult>("DELETE", `/hr/departments/${encodeURIComponent(id)}`));
}
