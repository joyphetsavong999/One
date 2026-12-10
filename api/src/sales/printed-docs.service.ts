import { Injectable } from "@nestjs/common";
import { gzipSync, gunzipSync } from "node:zlib";
import type { ActionResult } from "@one/domain/result";
import { MAX_PRINTED_HTML_BYTES, printedDocSchema } from "@one/domain/sales/inputs";
import { PrismaService } from "../core/prisma.service";
import type { ApiUser } from "../core/auth/session.guard";

/** ສຳເນົາເອກະສານທີ່ພິມ (gzip) — ທຸກຄົນທີ່ login */
@Injectable()
export class PrintedDocsService {
  constructor(private readonly prisma: PrismaService) {}

  /** ເກັບສຳເນົາເອກະສານທີ່ພິມ — ເກັບຕົວລ່າສຸດຕໍ່ (ເອກະສານ + docType) */
  async save(user: ApiUser, input: unknown): Promise<ActionResult> {
    const parsed = printedDocSchema.safeParse(input);
    if (!parsed.success) return { ok: false, error: "INVALID" };
    const { kind, id, docType, variant, html } = parsed.data;

    const size = Buffer.byteLength(html, "utf8");
    if (size > MAX_PRINTED_HTML_BYTES) return { ok: false, error: "TOO_LARGE" };

    const compressed = gzipSync(Buffer.from(html, "utf8"));
    const saleId = kind === "SALE" ? id : null;
    const quoteId = kind === "QUOTE" ? id : null;

    await this.prisma.$transaction([
      this.prisma.printedDoc.deleteMany({
        where: saleId ? { saleId, docType } : { quoteId: quoteId!, docType },
      }),
      this.prisma.printedDoc.create({
        data: {
          saleId,
          quoteId,
          docType,
          variant,
          html: compressed,
          size,
          userId: user.id,
        },
      }),
    ]);

    return { ok: true };
  }

  /** ດຶງ snapshot ໜຶ່ງ + ຄາຍ gzip ເປັນ HTML string */
  async get(id: string) {
    const doc = await this.prisma.printedDoc.findUnique({ where: { id } });
    if (!doc) return null;
    const html = gunzipSync(doc.html).toString("utf8");
    return { id: doc.id, docType: doc.docType, createdAt: doc.createdAt, html };
  }
}
