import { Body, Controller, Delete, Get, HttpCode, NotFoundException, Param, Post, Put, Res, UploadedFile, UseInterceptors } from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import type { Response } from "express";
import {
  getPriceComparison,
  getPurchasesPageData,
  listPurchasesToReceive,
  listSuppliers,
  reorderPage,
  requestsPage,
} from "@one/domain/purchasing/queries";
import { ATTACH_MAX_BYTES } from "@one/domain/purchasing/schemas";
import { PrismaService } from "../core/prisma.service";
import { CurrentUser, RequireAnyApp, RequireApp } from "../core/auth/decorators";
import type { ApiUser } from "../core/auth/session.guard";
import { PurchasesService, type AttachmentFile } from "./purchases.service";
import { RequestsService } from "./requests.service";

/**
 * ແອັບຈັດຊື້. ອ່ານ = VIEW; ສ້າງ PO / ຜູ້ສະໜອງ = EDIT; ອະນຸມັດ, ຍົກເລີກ, ປະຕິເສດ, ລຶບ = MANAGE.
 * ຮັບເຄື່ອງ + ໃບຂໍຊື້ ໃຊ້ໄດ້ທັງຈາກແອັບສາງ ແລະແອັບຈັດຊື້ (ສິດ EDIT ໃນແອັບໃດແອັບໜຶ່ງ).
 */
@Controller("purchasing")
export class PurchasingController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly purchases: PurchasesService,
    private readonly requests: RequestsService
  ) {}

  // ── ອ່ານ ──
  /** ຕົ້ນທຶນສິນຄ້າໃນຟອມ PO ຖືກສົ່ງໃຫ້ຜູ້ທີ່ເປີດໜ້ານີ້ໄດ້ (ຄືເດີມ) */
  @Get("purchases")
  @RequireApp("purchasing", "VIEW")
  purchasesPage() {
    return getPurchasesPageData(this.prisma);
  }

  /** PO ທີ່ລໍຖ້າຮັບເຄື່ອງ — ໜ້າ "ຮັບເຄື່ອງເຂົ້າ" ຂອງແອັບສາງ */
  @Get("to-receive")
  @RequireAnyApp(["warehouse", "VIEW"], ["purchasing", "VIEW"])
  toReceive() {
    return listPurchasesToReceive(this.prisma);
  }

  @Get("requests")
  @RequireApp("purchasing", "VIEW")
  requestsPage() {
    return requestsPage(this.prisma);
  }

  @Get("reorder")
  @RequireApp("purchasing", "VIEW")
  reorderPage() {
    return reorderPage(this.prisma);
  }

  @Get("prices")
  @RequireApp("purchasing", "VIEW")
  prices() {
    return getPriceComparison(this.prisma);
  }

  @Get("suppliers")
  @RequireApp("purchasing", "VIEW")
  suppliers() {
    return listSuppliers(this.prisma);
  }

  /** ໄຟລ໌ແນບໃບບິນຜູ້ສະໜອງ */
  @Get("attachments/:id")
  @RequireApp("purchasing", "VIEW")
  async attachment(@Param("id") id: string, @Res() res: Response) {
    const a = await this.prisma.purchaseAttachment.findUnique({ where: { id } });
    if (!a) throw new NotFoundException();
    res.set({
      "Content-Type": a.mimeType,
      "Content-Disposition": `inline; filename="${encodeURIComponent(a.filename)}"`,
      "Cache-Control": "private, max-age=3600",
    });
    res.send(Buffer.from(a.data));
  }

  // ── ໃບສັ່ງຊື້ ──
  @Post("purchases")
  @HttpCode(200)
  @RequireApp("purchasing", "EDIT")
  create(@CurrentUser() user: ApiUser, @Body() body: unknown) {
    return this.purchases.create(user, body);
  }

  @Post("purchases/:id/approve")
  @HttpCode(200)
  @RequireApp("purchasing", "MANAGE")
  approve(@CurrentUser() user: ApiUser, @Param("id") id: string) {
    return this.purchases.approve(user, id);
  }

  @Post("purchases/:id/receive")
  @HttpCode(200)
  @RequireAnyApp(["warehouse", "EDIT"], ["purchasing", "EDIT"])
  receive(@CurrentUser() user: ApiUser, @Param("id") id: string, @Body() body: unknown) {
    return this.purchases.receive(user, id, body);
  }

  @Post("purchases/:id/cancel")
  @HttpCode(200)
  @RequireApp("purchasing", "MANAGE")
  cancel(@CurrentUser() user: ApiUser, @Param("id") id: string) {
    return this.purchases.cancel(user, id);
  }

  @Post("purchases/:id/attachments")
  @HttpCode(200)
  @RequireApp("purchasing", "EDIT")
  @UseInterceptors(FileInterceptor("file", { limits: { fileSize: ATTACH_MAX_BYTES + 1, files: 1 } }))
  addAttachment(@Param("id") id: string, @UploadedFile() file?: AttachmentFile) {
    return this.purchases.addAttachment(id, file);
  }

  @Delete("attachments/:id")
  @RequireApp("purchasing", "MANAGE")
  deleteAttachment(@Param("id") id: string) {
    return this.purchases.deleteAttachment(id);
  }

  // ── ໃບຂໍຊື້ ──
  @Post("requests")
  @HttpCode(200)
  @RequireAnyApp(["warehouse", "EDIT"], ["purchasing", "EDIT"])
  createRequest(@CurrentUser() user: ApiUser, @Body() body: unknown) {
    return this.requests.create(user, body);
  }

  @Post("requests/:id/reject")
  @HttpCode(200)
  @RequireApp("purchasing", "MANAGE")
  rejectRequest(@CurrentUser() user: ApiUser, @Param("id") id: string) {
    return this.requests.reject(user, id);
  }

  @Post("requests/:id/purchase")
  @HttpCode(200)
  @RequireApp("purchasing", "EDIT")
  requestToPurchase(@CurrentUser() user: ApiUser, @Param("id") id: string, @Body() body: unknown) {
    return this.requests.toPurchase(user, id, body);
  }

  // ── ຜູ້ສະໜອງ ──
  @Put("suppliers")
  @RequireApp("purchasing", "EDIT")
  saveSupplier(@Body() body: unknown) {
    return this.requests.saveSupplier(body);
  }

  @Delete("suppliers/:id")
  @RequireApp("purchasing", "MANAGE")
  deleteSupplier(@Param("id") id: string) {
    return this.requests.deleteSupplier(id);
  }
}
