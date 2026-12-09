import { BadRequestException, Body, Controller, Get, HttpCode, Post, Query } from "@nestjs/common";
import { APP_KEYS } from "@one/domain/apps";
import { canApp, hasPermission } from "@one/domain/access/permissions";
import { getAppCounts, getDashboardData, getOverview, getProductNames, getReportRangeData } from "@one/domain/exec/queries";
import { PrismaService } from "../core/prisma.service";
import { CurrentUser, RequireApp } from "../core/auth/decorators";
import type { ApiUser } from "../core/auth/session.guard";

const date = (v: string | undefined) => {
  const d = v ? new Date(v) : null;
  if (!d || Number.isNaN(d.getTime())) throw new BadRequestException();
  return d;
};

/** ແອັບຜູ້ບໍລິຫານ: ພາບລວມ = VIEW, ລາຍງານ = MANAGE. ຕົວເລກເງິນ / ກຳໄລ ສະເພາະສິດ exec.viewProfit */
@Controller("exec")
export class ExecController {
  constructor(private readonly prisma: PrismaService) {}

  @Get("dashboard")
  @RequireApp("exec", "VIEW")
  async dashboard(@CurrentUser() user: ApiUser) {
    const [data, overview] = await Promise.all([
      getDashboardData(this.prisma),
      getOverview(this.prisma, hasPermission(user.access, "exec.viewProfit")),
    ]);
    return { ...data, overview };
  }

  /** ບິນ + ຄ່າໃຊ້ຈ່າຍ ໃນຊ່ວງ [from, to) (ISO) */
  @Get("reports")
  @RequireApp("exec", "MANAGE")
  reports(@Query("from") from?: string, @Query("to") to?: string) {
    return getReportRangeData(this.prisma, date(from), date(to));
  }

  @Post("product-names")
  @HttpCode(200)
  @RequireApp("exec", "MANAGE")
  productNames(@Body() body: { ids?: unknown }) {
    const ids = Array.isArray(body?.ids) ? body.ids.filter((x): x is string => typeof x === "string") : [];
    return getProductNames(this.prisma, ids);
  }

  /** ຕົວເລກ "ວຽກທີ່ຕ້ອງເຮັດ" ໃນ launcher — ?apps=retail,hr (ຄິດສະເພາະແອັບທີ່ຜູ້ໃຊ້ມີສິດ) */
  @Get("app-counts")
  appCounts(@CurrentUser() user: ApiUser, @Query("apps") apps?: string) {
    const want = (apps ?? "").split(",").filter((k) => (APP_KEYS as readonly string[]).includes(k));
    const visible = want.filter((k) => canApp(user.access, k as (typeof APP_KEYS)[number], "VIEW"));
    return getAppCounts(this.prisma, visible);
  }
}
