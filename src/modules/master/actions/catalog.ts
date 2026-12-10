"use server";

import { revalidatePath } from "next/cache";
import type { ActionResult } from "@/core/access/guard";
import { apiSend } from "@/core/api-client";

// ໂຕກາງ (BFF): logic ຢູ່ api/src/master/catalog.service.ts

async function done(p: Promise<ActionResult>): Promise<ActionResult> {
  const r = await p;
  if (r.ok) revalidatePath("/master/products");
  return r;
}

const id = (s: string) => encodeURIComponent(s);

export async function saveCategory(input: { id?: string; name: string }): Promise<ActionResult> {
  return done(apiSend("PUT", "/master/categories", input));
}

export async function deleteCategory(categoryId: string): Promise<ActionResult> {
  return done(apiSend("DELETE", `/master/categories/${id(categoryId)}`));
}

export async function saveUnit(input: { id?: string; name: string }): Promise<ActionResult> {
  return done(apiSend("PUT", "/master/units", input));
}

export async function deleteUnit(unitId: string): Promise<ActionResult> {
  return done(apiSend("DELETE", `/master/units/${id(unitId)}`));
}
