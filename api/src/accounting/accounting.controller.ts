import { Body, Controller, Delete, Get, HttpCode, Param, Post, Put, Query } from "@nestjs/common";
import {
  accountLedger,
  getPayables,
  hasOpeningBalance,
  listAccounts,
  listExpenseAccounts,
  listExpenses,
  listJournal,
  listPeriods,
  listSupplierPayments,
  statements,
} from "@one/domain/accounting/queries";
import { dateRange } from "@one/domain/accounting/range";
import { PrismaService } from "../core/prisma.service";
import { CurrentUser, RequireApp } from "../core/auth/decorators";
import type { ApiUser } from "../core/auth/session.guard";
import { ExpensesService } from "./expenses.service";
import { LedgerService } from "./ledger.service";

/** ແອັບບັນຊີ. ອ່ານ = VIEW; ຄ່າໃຊ້ຈ່າຍ / ຈ່າຍຜູ້ສະໜອງ = EDIT; ລົງເອງ, ຍອດຍົກມາ, ງວດ, ຜັງບັນຊີ, ລຶບ = MANAGE */
@Controller("accounting")
export class AccountingController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly expenses: ExpensesService,
    private readonly ledger: LedgerService
  ) {}

  // ── ອ່ານ ──
  /** ບັນທຶກປະຈຳວັນ 200 ລາຍການລ່າສຸດ + ຜັງບັນຊີ (ສຳລັບຟອມ) + ຍອດຍົກມາ (ຖ້າມີ) */
  @Get("journal")
  @RequireApp("accounting", "VIEW")
  async journal() {
    const [entries, accounts, opening] = await Promise.all([listJournal(this.prisma), listAccounts(this.prisma), hasOpeningBalance(this.prisma)]);
    return { entries, accounts, opening };
  }

  @Get("accounts")
  @RequireApp("accounting", "VIEW")
  accounts() {
    return listAccounts(this.prisma);
  }

  /** ບັນຊີແຍກປະເພດ ເງິນສົດ (1101) / ທະນາຄານ (1102) ໃນຊ່ວງວັນທີ */
  @Get("ledger")
  @RequireApp("accounting", "VIEW")
  accountLedger(@Query("acc") acc?: string, @Query("from") from?: string, @Query("to") to?: string) {
    const code = acc === "1102" ? "1102" : "1101";
    const r = dateRange({ from, to });
    return accountLedger(this.prisma, code, r.from, r.toExclusive);
  }

  @Get("statements")
  @RequireApp("accounting", "VIEW")
  statements(@Query("from") from?: string, @Query("to") to?: string) {
    const r = dateRange({ from, to });
    return statements(this.prisma, r.from, r.toExclusive);
  }

  @Get("payables")
  @RequireApp("accounting", "VIEW")
  async payables() {
    const [rows, payments] = await Promise.all([getPayables(this.prisma), listSupplierPayments(this.prisma)]);
    return { rows, payments };
  }

  @Get("expenses")
  @RequireApp("accounting", "VIEW")
  async expensesPage() {
    const [expenses, accounts] = await Promise.all([listExpenses(this.prisma), listExpenseAccounts(this.prisma)]);
    return { expenses, accounts };
  }

  @Get("periods")
  @RequireApp("accounting", "MANAGE")
  periods() {
    return listPeriods(this.prisma);
  }

  // ── ຄ່າໃຊ້ຈ່າຍ ──
  @Put("expenses")
  @RequireApp("accounting", "EDIT")
  saveExpense(@CurrentUser() user: ApiUser, @Body() body: unknown) {
    return this.expenses.save(user, body);
  }

  @Delete("expenses/:id")
  @RequireApp("accounting", "MANAGE")
  deleteExpense(@CurrentUser() user: ApiUser, @Param("id") id: string) {
    return this.expenses.remove(user, id);
  }

  // ── ບັນທຶກ / ຈ່າຍ / ງວດ / ຜັງບັນຊີ ──
  @Post("supplier-payments")
  @HttpCode(200)
  @RequireApp("accounting", "EDIT")
  paySupplier(@CurrentUser() user: ApiUser, @Body() body: unknown) {
    return this.ledger.paySupplier(user, body);
  }

  @Post("journal")
  @HttpCode(200)
  @RequireApp("accounting", "MANAGE")
  manualEntry(@CurrentUser() user: ApiUser, @Body() body: unknown) {
    return this.ledger.manualEntry(user, body);
  }

  @Post("opening")
  @HttpCode(200)
  @RequireApp("accounting", "MANAGE")
  opening(@CurrentUser() user: ApiUser, @Body() body: unknown) {
    return this.ledger.opening(user, body);
  }

  @Post("periods/close")
  @HttpCode(200)
  @RequireApp("accounting", "MANAGE")
  closePeriod(@CurrentUser() user: ApiUser, @Body() body: unknown) {
    return this.ledger.closePeriod(user, body);
  }

  @Post("periods/reopen")
  @HttpCode(200)
  @RequireApp("accounting", "MANAGE")
  reopenPeriod(@CurrentUser() user: ApiUser, @Body() body: unknown) {
    return this.ledger.reopenPeriod(user, body);
  }

  @Put("accounts")
  @RequireApp("accounting", "MANAGE")
  saveAccount(@CurrentUser() user: ApiUser, @Body() body: unknown) {
    return this.ledger.saveAccount(user, body);
  }
}
