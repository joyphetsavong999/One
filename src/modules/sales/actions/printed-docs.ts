"use server";

import { gzipSync, gunzipSync } from "node:zlib";
import { z } from "zod";
import { prisma } from "@/core/db/prisma";
import { requireLogin, type ActionResult } from "@/core/access/guard";

const MAX_HTML_BYTES = 3_000_000; // ~3MB HTML ກ່ອນ gzip (ກັນ abuse)

const saveSchema = z.object({
  kind: z.enum(["SALE", "QUOTE"]),
  id: z.string().min(1),
  docType: z.string().min(1),
  variant: z.string().default(""),
  html: z.string().min(1),
});

export type SavePrintedDocInput = z.infer<typeof saveSchema>;

/** ເກັບສະເໜົາເອກະສານທີ່ພິມ — ເກັບຕົວລ່າສຸດຕໍ່ (ເອກະສານ + docType) */
export async function savePrintedDoc(
  input: SavePrintedDocInput
): Promise<ActionResult> {
  const session = await requireLogin(); // ທຸກ role ທີ່ login
  const parsed = saveSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "INVALID" };
  const { kind, id, docType, variant, html } = parsed.data;

  const size = Buffer.byteLength(html, "utf8");
  if (size > MAX_HTML_BYTES) return { ok: false, error: "TOO_LARGE" };

  const compressed = gzipSync(Buffer.from(html, "utf8"));
  const saleId = kind === "SALE" ? id : null;
  const quoteId = kind === "QUOTE" ? id : null;

  await prisma.$transaction([
    prisma.printedDoc.deleteMany({
      where: saleId ? { saleId, docType } : { quoteId: quoteId!, docType },
    }),
    prisma.printedDoc.create({
      data: {
        saleId,
        quoteId,
        docType,
        variant,
        html: compressed,
        size,
        userId: session.user.id,
      },
    }),
  ]);

  return { ok: true };
}

/** ດຶງ snapshot ໜຶ່ງ + ຄາຍ gzip ເປັນ HTML string (ໃຊ້ໃນໜ້າ viewer) */
export async function getPrintedDoc(id: string) {
  await requireLogin();
  const doc = await prisma.printedDoc.findUnique({ where: { id } });
  if (!doc) return null;
  const html = gunzipSync(doc.html).toString("utf8");
  return { id: doc.id, docType: doc.docType, createdAt: doc.createdAt, html };
}
