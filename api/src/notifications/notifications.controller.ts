import { BadRequestException, Body, Controller, Get, HttpCode, Param, Post, Query } from "@nestjs/common";
import { APP_KEYS, type AppKey } from "@one/domain/apps";
import { listNotifications, markAllRead, markRead, unreadByApp } from "@one/domain/notifications";
import { PrismaService } from "../core/prisma.service";
import { CurrentUser } from "../core/auth/decorators";
import type { ApiUser } from "../core/auth/session.guard";

const isApp = (app: unknown): app is AppKey => typeof app === "string" && (APP_KEYS as readonly string[]).includes(app);

/** ແຈ້ງເຕືອນຂອງຜູ້ໃຊ້ປັດຈຸບັນ (login ເທົ່ານັ້ນ, ເຫັນ / ແກ້ໄດ້ແຕ່ຂອງຕົນເອງ) */
@Controller("notifications")
export class NotificationsController {
  constructor(private readonly prisma: PrismaService) {}

  /** ?app=retail → ແຈ້ງເຕືອນສະເພາະແອັບນັ້ນ (ກະດິ່ງ poll ທຸກ 60 ວິນາທີ) */
  @Get()
  list(@CurrentUser() user: ApiUser, @Query("app") app?: string) {
    if (!isApp(app)) throw new BadRequestException("BAD_APP");
    return listNotifications(this.prisma, user.id, app);
  }

  @Get("unread-by-app")
  unread(@CurrentUser() user: ApiUser) {
    return unreadByApp(this.prisma, user.id);
  }

  @Post(":id/read")
  @HttpCode(200)
  async read(@CurrentUser() user: ApiUser, @Param("id") id: string) {
    await markRead(this.prisma, user.id, id);
    return { ok: true };
  }

  @Post("read-all")
  @HttpCode(200)
  async readAll(@CurrentUser() user: ApiUser, @Body() body: { app?: unknown }) {
    if (isApp(body?.app)) await markAllRead(this.prisma, user.id, body.app);
    return { ok: true };
  }
}
