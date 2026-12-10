import { Body, Controller, Get, HttpCode, Param, Post } from "@nestjs/common";
import { getQuotesPageData, listDebtorSales, listSalesOrders } from "@one/domain/wholesale/queries";
import { PrismaService } from "../core/prisma.service";
import { CurrentUser, RequireApp } from "../core/auth/decorators";
import type { ApiUser } from "../core/auth/session.guard";
import { OrdersService } from "./orders.service";
import { QuotesService } from "./quotes.service";

/** ແອັບຂາຍສົ່ງ. ອ່ານ = VIEW; ໃບສະເໜີ, ຢືນຢັນເປັນໃບສັ່ງຂາຍ, ອອກບິນ = EDIT; ຍົກເລີກໃບສັ່ງຂາຍ = MANAGE */
@Controller("wholesale")
export class WholesaleController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly quotes: QuotesService,
    private readonly orders: OrdersService
  ) {}

  // ── ອ່ານ ──
  @Get("quotes")
  @RequireApp("wholesale", "VIEW")
  quotesPage() {
    return getQuotesPageData(this.prisma);
  }

  @Get("orders")
  @RequireApp("wholesale", "VIEW")
  ordersPage() {
    return listSalesOrders(this.prisma);
  }

  @Get("debtors")
  @RequireApp("wholesale", "VIEW")
  debtors() {
    return listDebtorSales(this.prisma);
  }

  // ── ໃບສະເໜີລາຄາ ──
  @Post("quotes")
  @HttpCode(200)
  @RequireApp("wholesale", "EDIT")
  createQuote(@CurrentUser() user: ApiUser, @Body() body: unknown) {
    return this.quotes.create(user, body);
  }

  @Post("quotes/:id/cancel")
  @HttpCode(200)
  @RequireApp("wholesale", "EDIT")
  cancelQuote(@Param("id") id: string) {
    return this.quotes.cancel(id);
  }

  // ── ໃບສັ່ງຂາຍ ──
  @Post("quotes/:id/order")
  @HttpCode(200)
  @RequireApp("wholesale", "EDIT")
  orderFromQuote(@CurrentUser() user: ApiUser, @Param("id") id: string) {
    return this.orders.fromQuote(user, id);
  }

  @Post("orders/:id/invoice")
  @HttpCode(200)
  @RequireApp("wholesale", "EDIT")
  invoice(@CurrentUser() user: ApiUser, @Param("id") id: string, @Body() body: unknown) {
    return this.orders.invoice(user, id, body);
  }

  @Post("orders/:id/cancel")
  @HttpCode(200)
  @RequireApp("wholesale", "MANAGE")
  cancelOrder(@CurrentUser() user: ApiUser, @Param("id") id: string) {
    return this.orders.cancel(user, id);
  }
}
