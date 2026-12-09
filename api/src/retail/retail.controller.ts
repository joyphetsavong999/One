import { BadRequestException, Body, Controller, Get, HttpCode, Param, Post, Query } from "@nestjs/common";
import { canApp, hasPermission } from "@one/domain/access/permissions";
import { getOpenShift } from "@one/domain/retail/shift";
import { getPosPageData, getShiftsPageData, listPrintedDocs, listSalesHistory } from "@one/domain/retail/queries";
import { getDailyReport, parseReportDay } from "@one/domain/retail/report";
import { PrismaService } from "../core/prisma.service";
import { CurrentUser, RequireApp } from "../core/auth/decorators";
import type { ApiUser } from "../core/auth/session.guard";
import { SalesService } from "../sales/sales.service";
import { ShiftsService } from "./shifts.service";
import { HeldService } from "./held.service";
import { listHeldBills } from "@one/domain/retail/held";

const withId = (body: unknown, key: string, id: string) => ({ ...(typeof body === "object" && body ? body : {}), [key]: id });

/** ແອັບຂາຍໜ້າຮ້ານ. ອ່ານ = VIEW; ຂາຍ, ເປີດ / ປິດກະ = EDIT (ປິດກະຄົນອື່ນ = MANAGE) */
@Controller("retail")
export class RetailController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly shifts: ShiftsService,
    private readonly sales: SalesService,
    private readonly held: HeldService
  ) {}

  // ── ອ່ານ ──
  @Get("pos")
  @RequireApp("retail", "VIEW")
  pos(@Query("quote") quote?: string) {
    return getPosPageData(this.prisma, quote || undefined);
  }

  @Get("sales")
  @RequireApp("retail", "VIEW")
  salesHistory() {
    return listSalesHistory(this.prisma);
  }

  @Get("documents")
  @RequireApp("retail", "VIEW")
  documents(@Query("kind") kind?: string) {
    return listPrintedDocs(this.prisma, kind === "SALE" ? "SALE" : kind === "QUOTE" ? "QUOTE" : null);
  }

  /** ກະທີ່ເປີດຢູ່ຂອງຂ້ອຍ + ປະຫວັດກະ (ທຸກຄົນ ຖ້າເປັນຜູ້ຈັດການ) */
  @Get("shifts")
  @RequireApp("retail", "VIEW")
  shiftsPage(@CurrentUser() user: ApiUser) {
    return getShiftsPageData(this.prisma, user.id, canApp(user.access, "retail", "MANAGE"));
  }

  /** ກະທີ່ເປີດຢູ່ຂອງຂ້ອຍ (null = ຍັງບໍ່ເປີດ) — ໜ້າ POS ໃຊ້ກວດກ່ອນຂາຍ */
  @Get("shifts/mine")
  @RequireApp("retail", "VIEW")
  async myShift(@CurrentUser() user: ApiUser) {
    return { shift: await getOpenShift(this.prisma, user.id) };
  }

  /**
   * ລາຍງານປະຈຳວັນ ?date=YYYY-MM-DD&userId=
   * ບໍ່ມີສິດ MANAGE → ເຫັນແຕ່ຍອດຂອງຕົນເອງສະເໝີ (userId ທີ່ສົ່ງມາຖືກບໍ່ສົນໃຈ).
   * ຕົ້ນທຶນ / ກຳໄລ ສະເພາະສິດ exec.viewProfit
   */
  @Get("report")
  @RequireApp("retail", "VIEW")
  report(@CurrentUser() user: ApiUser, @Query("date") date?: string, @Query("userId") userId?: string) {
    const day = parseReportDay(date);
    if (!day) throw new BadRequestException("BAD_DATE");
    const seeAll = canApp(user.access, "retail", "MANAGE");
    return getDailyReport(this.prisma, {
      ...day,
      userId: seeAll ? userId || null : user.id,
      seeAll,
      withProfit: hasPermission(user.access, "exec.viewProfit"),
    });
  }

  /** ບິນທີ່ພັກໄວ້ (ທຸກແຄຊເຊຍເຫັນ) */
  @Get("held")
  @RequireApp("retail", "VIEW")
  heldBills() {
    return listHeldBills(this.prisma);
  }

  // ── ຂຽນ ──
  @Post("sales")
  @HttpCode(200)
  @RequireApp("retail", "EDIT")
  createSale(@CurrentUser() user: ApiUser, @Body() body: unknown) {
    return this.sales.create(user, body);
  }

  @Post("shifts")
  @HttpCode(200)
  @RequireApp("retail", "EDIT")
  openShift(@CurrentUser() user: ApiUser, @Body() body: unknown) {
    return this.shifts.open(user, body);
  }

  @Post("shifts/:id/close")
  @HttpCode(200)
  @RequireApp("retail", "EDIT")
  closeShift(@CurrentUser() user: ApiUser, @Param("id") id: string, @Body() body: unknown) {
    return this.shifts.close(user, withId(body, "shiftId", id));
  }

  // ── ບິນທີ່ພັກ ──
  @Post("held")
  @HttpCode(200)
  @RequireApp("retail", "EDIT")
  hold(@CurrentUser() user: ApiUser, @Body() body: unknown) {
    return this.held.hold(user, body);
  }

  @Post("held/:id/resume")
  @HttpCode(200)
  @RequireApp("retail", "EDIT")
  resume(@CurrentUser() user: ApiUser, @Param("id") id: string) {
    return this.held.resume(user, id);
  }

  /** ຄົນທີ່ພັກ ຫຼື MANAGE (ກວດໃນ service) */
  @Post("held/:id/discard")
  @HttpCode(200)
  @RequireApp("retail", "EDIT")
  discard(@CurrentUser() user: ApiUser, @Param("id") id: string) {
    return this.held.discard(user, id);
  }
}
