import { Body, Controller, Get, HttpCode, NotFoundException, Param, Post, Put } from "@nestjs/common";
import { quoteDocument, saleDocument } from "@one/domain/sales/documents";
import { PrismaService } from "../core/prisma.service";
import { CurrentUser, RequireAnyApp, RequireApp } from "../core/auth/decorators";
import type { ApiUser } from "../core/auth/session.guard";
import { PrintedDocsService } from "./printed-docs.service";
import { SalesService } from "./sales.service";

const withId = (body: unknown, key: string, id: string) => ({ ...(typeof body === "object" && body ? body : {}), [key]: id });

/**
 * ບິນຂາຍຫຼັງຂາຍ (ໃຊ້ຮ່ວມ ຂາຍໜ້າຮ້ານ + ຂາຍສົ່ງ). ແກ້ຈັດສົ່ງ / ສົ່ງແລ້ວ = ຂາຍໜ້າຮ້ານ EDIT;
 * ຮັບຄືນ / ຍົກເລີກ = ຂາຍໜ້າຮ້ານ MANAGE; ຮັບຊຳລະໜີ້ = EDIT ໃນຂາຍໜ້າຮ້ານ ຫຼືຂາຍສົ່ງ.
 * ເອກະສານພິມ: ທຸກຄົນທີ່ login (ຄືເດີມ)
 */
@Controller("sales")
export class SalesController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly sales: SalesService,
    private readonly docs: PrintedDocsService
  ) {}

  @Put(":id/shipping")
  @RequireApp("retail", "EDIT")
  shipping(@Param("id") id: string, @Body() body: unknown) {
    return this.sales.updateShipping(id, body);
  }

  @Post(":id/delivered")
  @HttpCode(200)
  @RequireApp("retail", "EDIT")
  delivered(@Param("id") id: string) {
    return this.sales.markDelivered(id);
  }

  @Post(":id/return")
  @HttpCode(200)
  @RequireApp("retail", "MANAGE")
  returnItems(@CurrentUser() user: ApiUser, @Param("id") id: string, @Body() body: unknown) {
    return this.sales.returnItems(user, withId(body, "saleId", id));
  }

  @Post(":id/cancel")
  @HttpCode(200)
  @RequireApp("retail", "MANAGE")
  cancel(@CurrentUser() user: ApiUser, @Param("id") id: string, @Body() body: unknown) {
    return this.sales.cancel(user, withId(body, "saleId", id));
  }

  @Post(":id/payments")
  @HttpCode(200)
  @RequireAnyApp(["retail", "EDIT"], ["wholesale", "EDIT"])
  payment(@CurrentUser() user: ApiUser, @Param("id") id: string, @Body() body: unknown) {
    return this.sales.receivePayment(user, withId(body, "saleId", id));
  }

  // ── ເອກະສານພິມ (login ເທົ່ານັ້ນ) ──
  @Get(":id/document")
  async saleDocument(@Param("id") id: string) {
    const doc = await saleDocument(this.prisma, id);
    if (!doc) throw new NotFoundException();
    return doc;
  }

  @Get("quotes/:id/document")
  async quoteDocument(@Param("id") id: string) {
    const doc = await quoteDocument(this.prisma, id);
    if (!doc) throw new NotFoundException();
    return doc;
  }

  @Post("printed-docs")
  @HttpCode(200)
  savePrinted(@CurrentUser() user: ApiUser, @Body() body: unknown) {
    return this.docs.save(user, body);
  }

  @Get("printed-docs/:id")
  async printed(@Param("id") id: string) {
    const doc = await this.docs.get(id);
    if (!doc) throw new NotFoundException();
    return doc;
  }
}
