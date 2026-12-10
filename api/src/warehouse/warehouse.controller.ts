import { Body, Controller, Get, HttpCode, NotFoundException, Param, Post } from "@nestjs/common";
import { getLowStock, getPickingData, getStockCount, getStockPageData, listStockCounts } from "@one/domain/warehouse/queries";
import { listCategories } from "@one/domain/master/queries";
import { PrismaService } from "../core/prisma.service";
import { CurrentUser, RequireApp } from "../core/auth/decorators";
import type { ApiUser } from "../core/auth/session.guard";
import { WarehouseService } from "./warehouse.service";

/** ແອັບສາງ. ອ່ານ = VIEW; ເລີ່ມນັບ / ບັນທຶກຈຳນວນນັບ = EDIT; ປັບສະຕັອກ, ປິດ / ຍົກເລີກຮອບນັບ = MANAGE */
@Controller("warehouse")
export class WarehouseController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly warehouse: WarehouseService
  ) {}

  // ── ອ່ານ ──
  @Get("stock")
  @RequireApp("warehouse", "VIEW")
  stock() {
    return getStockPageData(this.prisma);
  }

  @Get("counts")
  @RequireApp("warehouse", "VIEW")
  counts() {
    return listStockCounts(this.prisma);
  }

  @Get("counts/:id")
  @RequireApp("warehouse", "VIEW")
  async count(@Param("id") id: string) {
    const c = await getStockCount(this.prisma, id);
    if (!c) throw new NotFoundException();
    return c;
  }

  /** ໝວດສິນຄ້າ (ເລືອກນັບສະຕັອກເທື່ອລະໝວດ) */
  @Get("categories")
  @RequireApp("warehouse", "VIEW")
  categories() {
    return listCategories(this.prisma);
  }

  @Get("picking")
  @RequireApp("warehouse", "VIEW")
  picking() {
    return getPickingData(this.prisma);
  }

  @Get("low-stock")
  @RequireApp("warehouse", "VIEW")
  lowStock() {
    return getLowStock(this.prisma);
  }

  // ── ຂຽນ ──
  @Post("adjust")
  @HttpCode(200)
  @RequireApp("warehouse", "MANAGE")
  adjust(@CurrentUser() user: ApiUser, @Body() body: unknown) {
    return this.warehouse.adjust(user, body);
  }

  @Post("counts")
  @HttpCode(200)
  @RequireApp("warehouse", "EDIT")
  startCount(@CurrentUser() user: ApiUser, @Body() body: unknown) {
    return this.warehouse.startCount(user, body);
  }

  @Post("counts/:id/save")
  @HttpCode(200)
  @RequireApp("warehouse", "EDIT")
  saveCount(@Param("id") id: string, @Body() body: unknown) {
    return this.warehouse.saveCount(id, body);
  }

  @Post("counts/:id/post")
  @HttpCode(200)
  @RequireApp("warehouse", "MANAGE")
  postCount(@CurrentUser() user: ApiUser, @Param("id") id: string) {
    return this.warehouse.postCount(user, id);
  }

  @Post("counts/:id/cancel")
  @HttpCode(200)
  @RequireApp("warehouse", "MANAGE")
  cancelCount(@CurrentUser() user: ApiUser, @Param("id") id: string) {
    return this.warehouse.cancelCount(user, id);
  }
}
