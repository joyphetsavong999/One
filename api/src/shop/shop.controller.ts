import { Controller, Get, NotFoundException, Res } from "@nestjs/common";
import type { Response } from "express";
import { getExchangeRates, getSettings } from "@one/domain/settings";
import { PrismaService } from "../core/prisma.service";
import { Public } from "../core/auth/decorators";

/** ຂໍ້ມູນຮ້ານທີ່ທຸກໜ້າໃຊ້ (ຫົວແອັບ, ໜ້າພິມ, manifest) + ຮູບ / ຟອນທີ່ຮ້ານອັບໂຫຼດ */
@Controller("shop")
export class ShopController {
  constructor(private readonly prisma: PrismaService) {}

  /** ການຕັ້ງຄ່າຮ້ານທັງໝົດ (ໜ້າພິມ, launcher) — login ເທົ່ານັ້ນ */
  @Get("settings")
  settings() {
    return getSettings(this.prisma);
  }

  @Get("rates")
  rates() {
    return getExchangeRates(this.prisma);
  }

  /** ຊື່ຮ້ານ — ບໍ່ຕ້ອງ login (manifest ຂອງ PWA) */
  @Get("name")
  @Public()
  async name() {
    const row = await this.prisma.setting.findUnique({ where: { key: "shop_name" } });
    return { name: row?.value ?? "" };
  }

  /** ໂລໂກ້ — ບໍ່ຕ້ອງ login (ໃຊ້ໃນໜ້າ login ດ້ວຍ) */
  @Get("logo")
  @Public()
  logo(@Res() res: Response) {
    return this.sendDataUrl(res, "shop_logo", /^data:(image\/[\w.+-]+);base64,(.+)$/, "public, max-age=300");
  }

  /** QR ຈ່າຍເງິນ (ໜ້າຕັ້ງຄ່າ + ໜ້າພິມ) */
  @Get("qr")
  qr(@Res() res: Response) {
    return this.sendDataUrl(res, "payment_qr", /^data:(image\/[\w.+-]+);base64,(.+)$/, "public, max-age=300");
  }

  /** ຟອນທີ່ຮ້ານອັບໂຫຼດເອງ (@font-face ຂອງໜ້າພິມ) */
  @Get("font")
  font(@Res() res: Response) {
    return this.sendDataUrl(res, "doc_font_custom", /^data:(font\/[\w+-]+);base64,(.+)$/, "private, max-age=3600");
  }

  private async sendDataUrl(res: Response, key: string, re: RegExp, cache: string) {
    const row = await this.prisma.setting.findUnique({ where: { key } });
    const m = row?.value.match(re);
    if (!m) throw new NotFoundException();
    res.set({ "Content-Type": m[1], "Cache-Control": cache });
    res.send(Buffer.from(m[2], "base64"));
  }
}
