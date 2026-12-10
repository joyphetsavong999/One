import { Injectable } from "@nestjs/common";
import type { ActionResult } from "@one/domain/result";
import { FONT_MAX_BYTES, FONT_MIME, IMAGE_MAX_BYTES, settingsSchema } from "@one/domain/master/schemas";
import { PrismaService } from "../core/prisma.service";
import type { ApiUser } from "../core/auth/session.guard";

export type UploadedFileLike = { originalname: string; mimetype: string; size: number; buffer: Buffer };

/** ຕັ້ງຄ່າຮ້ານ + ໂລໂກ້ / QR / ຟອນເອກະສານ (ເກັບເປັນ data URL ໃນ settings) */
@Injectable()
export class SettingsService {
  constructor(private readonly prisma: PrismaService) {}

  async save(user: ApiUser, input: unknown): Promise<ActionResult> {
    const parsed = settingsSchema.safeParse(input);
    if (!parsed.success) return { ok: false, error: "ຂໍ້ມູນບໍ່ຄົບຖ້ວນ" };
    const entries = Object.entries(parsed.data).map(([key, value]) => ({ key, value: String(value) }));
    const before = await this.prisma.setting.findMany({ where: { key: { in: entries.map((e) => e.key) } } });
    const old = new Map(before.map((b) => [b.key, b.value]));
    const changed = entries.filter((e) => old.get(e.key) !== e.value);
    await this.prisma.$transaction([
      ...entries.map((e) => this.prisma.setting.upsert({ where: { key: e.key }, update: { value: e.value }, create: e })),
      // ບັນທຶກສະເພາະຄ່າທີ່ປ່ຽນ (ເຊັ່ນ ອັດຕາແລກປ່ຽນ) — ເກົ່າ → ໃໝ່
      ...(changed.length > 0
        ? [
            this.prisma.auditLog.create({
              data: {
                userId: user.id,
                action: "settings.update",
                refType: "settings",
                detail: Object.fromEntries(changed.map((e) => [e.key, { from: old.get(e.key) ?? null, to: e.value }])),
              },
            }),
          ]
        : []),
    ]);
    return { ok: true };
  }

  /** ໂລໂກ້ຮ້ານ ຫຼື QR ຈ່າຍເງິນ */
  async saveImage(key: "shop_logo" | "payment_qr", file?: UploadedFileLike): Promise<ActionResult> {
    if (!file || file.size === 0) return { ok: false, error: "ກະລຸນາເລືອກໄຟລ໌ຮູບ" };
    if (!file.mimetype.startsWith("image/")) return { ok: false, error: "ຮອງຮັບສະເພາະໄຟລ໌ຮູບ" };
    if (file.size > IMAGE_MAX_BYTES) return { ok: false, error: "ໄຟລ໌ໃຫຍ່ເກີນ 500KB" };
    const value = `data:${file.mimetype};base64,${file.buffer.toString("base64")}`;
    await this.prisma.setting.upsert({ where: { key }, update: { value }, create: { key, value } });
    return { ok: true };
  }

  async removeImage(key: "shop_logo" | "payment_qr"): Promise<ActionResult> {
    await this.prisma.setting.deleteMany({ where: { key } });
    return { ok: true };
  }

  /** ຟອນເອກະສານທີ່ອັບໂຫຼດເອງ (.ttf/.otf/.woff/.woff2) */
  async saveFont(file?: UploadedFileLike): Promise<ActionResult> {
    if (!file || file.size === 0) return { ok: false, error: "ກະລຸນາເລືອກໄຟລ໌ຟອນ" };
    const ext = file.originalname.split(".").pop()?.toLowerCase() ?? "";
    const mime = FONT_MIME[ext];
    if (!mime) return { ok: false, error: "ຮອງຮັບສະເພາະ .ttf .otf .woff .woff2" };
    if (file.size > FONT_MAX_BYTES) return { ok: false, error: "ໄຟລ໌ໃຫຍ່ເກີນ 2MB" };
    const value = `data:${mime};base64,${file.buffer.toString("base64")}`;
    const name = file.originalname.replace(/\.[^.]+$/, "");
    await this.prisma.$transaction([
      this.prisma.setting.upsert({ where: { key: "doc_font_custom" }, update: { value }, create: { key: "doc_font_custom", value } }),
      this.prisma.setting.upsert({ where: { key: "doc_font_custom_name" }, update: { value: name }, create: { key: "doc_font_custom_name", value: name } }),
    ]);
    return { ok: true };
  }

  async removeFont(): Promise<ActionResult> {
    await this.prisma.$transaction([
      this.prisma.setting.deleteMany({ where: { key: { in: ["doc_font_custom", "doc_font_custom_name"] } } }),
      // ຖ້າກຳລັງໃຊ້ຟອນອັບໂຫຼດຢູ່ → ກັບໄປຟອນມາດຕະຖານ
      this.prisma.setting.updateMany({ where: { key: "doc_font", value: "custom" }, data: { value: "phetsarath" } }),
    ]);
    return { ok: true };
  }
}
