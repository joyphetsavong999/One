import { BadRequestException, Body, ForbiddenException, NotFoundException, Controller, Get, HttpCode, Param, Post, Query } from "@nestjs/common";
import { canApp, canPriceCheck, hasPermission } from "@one/domain/access/permissions";
import { getOpenShift } from "@one/domain/retail/shift";
import { getPosPageData, getShiftsPageData, listPrintedDocs, listSalesHistory } from "@one/domain/retail/queries";
import { getDailyReport, parseReportDay } from "@one/domain/retail/report";
import { PrismaService } from "../core/prisma.service";
import { CurrentUser, RequireApp } from "../core/auth/decorators";
import type { ApiUser } from "../core/auth/session.guard";
import { SalesService } from "../sales/sales.service";
import { ShiftsService } from "./shifts.service";
import { HeldService } from "./held.service";
import { DebtorsService } from "./debtors.service";
import { getRetailDebtor, listRetailDebtors } from "@one/domain/retail/debtors";
import { listHeldBills } from "@one/domain/retail/held";
import { createQuickCustomer, quickCustomerSchema, type QuickCustomerResult } from "@one/domain/retail/customers";
import { listReturns, lookupSaleForReturn } from "@one/domain/retail/returns";
import {
  PRICE_CHECK_MAX_Q,
  priceCheckByCategory,
  priceCheckCategories,
  searchPriceCheck,
} from "@one/domain/retail/price-check";

const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

const withId = (body: unknown, key: string, id: string) => ({ ...(typeof body === "object" && body ? body : {}), [key]: id });

/** ແອັບຂາຍໜ້າຮ້ານ. ອ່ານ = VIEW; ຂາຍ, ເປີດ / ປິດກະ = EDIT (ປິດກະຄົນອື່ນ = MANAGE) */
@Controller("retail")
export class RetailController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly shifts: ShiftsService,
    private readonly sales: SalesService,
    private readonly held: HeldService,
    private readonly debtors: DebtorsService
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

  /**
   * ກວດລາຄາ ?q= (barcode / SKU / ຄຳຄົ້ນ) ຫຼື ?categoryId=. ບໍ່ມີ @RequireApp:
   * ຜູ້ມີສິດຂາຍ (retail EDIT) ຫຼືສິດ retail.priceCheck ເທົ່ານັ້ນ — ຂົນສົ່ງ / ສາງ ບໍ່ເຫັນລາຄາ
   */
  /** ເພີ່ມລູກຄ້າໃໝ່ຈາກ POS (ລາຄາຍ່ອຍ, ວົງເງິນ 0). ເບີໂທຊ້ຳ → ໄດ້ຄົນເດີມ (created: false) */
  @Post("customers")
  @HttpCode(200)
  @RequireApp("retail", "EDIT")
  async addCustomer(@CurrentUser() user: ApiUser, @Body() body: unknown): Promise<QuickCustomerResult> {
    const parsed = quickCustomerSchema.safeParse(body);
    if (!parsed.success) {
      const bad = parsed.error.issues[0];
      if (bad?.path[0] === "name") return { ok: false, error: "ກະລຸນາໃສ່ຊື່ລູກຄ້າ" };
      if (bad?.path[0] === "phone") return { ok: false, error: "ເບີໂທບໍ່ຖືກຕ້ອງ" };
      return { ok: false, error: "ຂໍ້ມູນບໍ່ຄົບຖ້ວນ" };
    }
    const r = await this.prisma.$transaction((tx) => createQuickCustomer(tx, user.id, parsed.data));
    return { ok: true, ...r };
  }

  @Get("price-check")
  priceCheck(@CurrentUser() user: ApiUser, @Query("q") q?: string, @Query("categoryId") categoryId?: string) {
    if (!canPriceCheck(user.access)) throw new ForbiddenException();
    const query = (q ?? "").trim();
    if (query.length > PRICE_CHECK_MAX_Q) throw new BadRequestException("Q_TOO_LONG");
    if (query) return searchPriceCheck(this.prisma, query);
    if (categoryId) return priceCheckByCategory(this.prisma, categoryId);
    throw new BadRequestException("EMPTY_Q");
  }

  @Get("price-check/categories")
  async priceCheckCats(@CurrentUser() user: ApiUser) {
    if (!canPriceCheck(user.access)) throw new ForbiddenException();
    return { categories: await priceCheckCategories(this.prisma) };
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

  /** ໃບຮັບຄືນ ?from=YYYY-MM-DD&to=YYYY-MM-DD (ລວມວັນ to). ບໍ່ສົ່ງ = 7 ມື້ຫຼ້າສຸດ. ສູງສຸດ 92 ມື້ */
  @Get("returns")
  @RequireApp("retail", "VIEW")
  returns(@Query("from") from?: string, @Query("to") to?: string) {
    const now = new Date();
    const end = to ? parseReportDay(to) : parseReportDay(ymd(now));
    const start = from ? parseReportDay(from) : parseReportDay(ymd(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6)));
    if (!start || !end || start.from > end.from) throw new BadRequestException("BAD_DATE");
    if (end.to.getTime() - start.from.getTime() > 92 * 86_400_000) throw new BadRequestException("RANGE_TOO_LONG");
    return listReturns(this.prisma, { from: start.from, to: end.to });
  }

  /** ບິນສຳລັບຮັບຄືນ ?code=INV-... ຫຼື ?id= — ບໍ່ພົບ → 404 */
  @Get("returns/lookup")
  @RequireApp("retail", "VIEW")
  async lookupForReturn(@Query("code") code?: string, @Query("id") id?: string) {
    const sale = await lookupSaleForReturn(this.prisma, { code, id });
    if (!sale) throw new NotFoundException();
    return sale;
  }

  /** ລູກໜີ້ໜ້າຮ້ານ (ບິນ RETAIL ທີ່ຄ້າງ) ຈັດກຸ່ມຕາມລູກຄ້າ */
  @Get("debtors")
  @RequireApp("retail", "VIEW")
  debtorList() {
    return listRetailDebtors(this.prisma);
  }

  @Get("debtors/:customerId")
  @RequireApp("retail", "VIEW")
  async debtor(@Param("customerId") customerId: string) {
    const d = await getRetailDebtor(this.prisma, customerId);
    if (!d) throw new NotFoundException();
    return d;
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

  // ── ລູກໜີ້ ──
  /** ຮັບຊຳລະ: ບິນທີ່ເລືອກ (saleIds) ຫຼືທຸກບິນທີ່ຄ້າງ ເກົ່າສຸດກ່ອນ */
  @Post("debtors/:customerId/payments")
  @HttpCode(200)
  @RequireApp("retail", "EDIT")
  collectDebt(@CurrentUser() user: ApiUser, @Param("customerId") customerId: string, @Body() body: unknown) {
    return this.debtors.collect(user, customerId, body);
  }
}
