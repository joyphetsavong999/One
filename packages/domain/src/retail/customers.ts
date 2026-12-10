import { z } from "zod";
import type { Tx } from "../db";
import { audit } from "../audit";
import { normalizePhone } from "../master/customer-search";

// ເພີ່ມລູກຄ້າໃໝ່ຈາກ POS: ຊື່ / ເບີ / ທີ່ຢູ່ ເທົ່ານັ້ນ. ລາຄາຂາຍຍ່ອຍ + ວົງເງິນ 0 ສະເໝີ
// (ວົງເງິນ / ລະດັບລາຄາ ຕັ້ງໃນແອັບຂໍ້ມູນຫຼັກ). ເບີໂທຊ້ຳ → ໃຊ້ລູກຄ້າຄົນເດີມ ບໍ່ສ້າງໃໝ່

export const quickCustomerSchema = z.object({
  name: z.string().trim().min(1).max(120),
  phone: z
    .string()
    .trim()
    .max(30)
    .optional()
    .refine((p) => !p || /^\d{6,15}$/.test(normalizePhone(p)), { message: "BAD_PHONE" }),
  address: z.string().trim().max(300).optional(),
});

export type QuickCustomerInput = { name: string; phone?: string; address?: string };

export type PosCustomer = {
  id: string;
  name: string;
  phone: string | null;
  address: string | null;
  priceTier: "RETAIL" | "WHOLESALE_CASH" | "WHOLESALE_CREDIT" | "PROJECT";
  creditLimit: string;
  outstanding: number;
};

export type QuickCustomerResult =
  | { ok: true; created: boolean; customer: PosCustomer }
  | { ok: false; error: string };

/** ສ້າງ (ຫຼືຫາຄົນເດີມທີ່ເບີກົງກັນ). ເອີ້ນໃນ transaction — ລັອກຕາມເບີ ກັນ 2 ເຄື່ອງສ້າງຊ້ຳພ້ອມກັນ */
export async function createQuickCustomer(
  tx: Tx,
  userId: string,
  input: { name: string; phone?: string; address?: string }
): Promise<{ created: boolean; customer: PosCustomer }> {
  const phone = normalizePhone(input.phone);
  if (phone) {
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${`customer-phone:${phone}`}))::text`;
    const same = await tx.$queryRaw<{ id: string }[]>`
      SELECT id FROM customers
      WHERE "isActive" = true AND phone IS NOT NULL
        AND (CASE WHEN regexp_replace(phone, '\\D', '', 'g') LIKE '856%'
                  THEN '0' || substr(regexp_replace(phone, '\\D', '', 'g'), 4)
                  ELSE regexp_replace(phone, '\\D', '', 'g') END) = ${phone}
      ORDER BY id LIMIT 1`;
    if (same.length > 0) return { created: false, customer: await posCustomer(tx, same[0].id) };
  }
  const c = await tx.customer.create({
    data: {
      name: input.name,
      phone: input.phone?.trim() || null,
      address: input.address?.trim() || null,
      priceTier: "RETAIL",
      creditLimit: 0,
    },
  });
  await audit(tx, { userId, action: "customer.create", refType: "customer", refId: c.id, detail: { name: c.name, phone: c.phone, source: "pos" } });
  return { created: true, customer: await posCustomer(tx, c.id) };
}

async function posCustomer(tx: Tx, id: string): Promise<PosCustomer> {
  const c = await tx.customer.findUniqueOrThrow({
    where: { id },
    select: { id: true, name: true, phone: true, address: true, priceTier: true, creditLimit: true },
  });
  const agg = await tx.sale.aggregate({
    where: { customerId: id, status: "COMPLETED", paymentStatus: { in: ["UNPAID", "PARTIAL"] } },
    _sum: { total: true, paidAmount: true },
  });
  return {
    ...c,
    creditLimit: c.creditLimit.toString(),
    outstanding: Math.round((Number(agg._sum.total ?? 0) - Number(agg._sum.paidAmount ?? 0)) * 100) / 100,
  };
}
