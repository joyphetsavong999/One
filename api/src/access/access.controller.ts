import { Body, Controller, Delete, Get, HttpCode, Param, Post, Put, Query } from "@nestjs/common";
import { getUserAccessDetail, listAuditLogs, listLoginLogs, listRoles, listUsers } from "@one/domain/access/queries";
import { PrismaService } from "../core/prisma.service";
import { CurrentUser, RequireApp, RequireOwner } from "../core/auth/decorators";
import type { ApiUser } from "../core/auth/session.guard";
import { RolesService } from "./roles.service";
import { UsersService } from "./users.service";

/** ແອັບຈັດການສິດ: ອ່ານ = ສິດ VIEW ໃນແອັບ; ທຸກການແກ້ໄຂ = ເຈົ້າຂອງຮ້ານເທົ່ານັ້ນ (ກັນໃຫ້ສິດຕົນເອງເພີ່ມ) */
@Controller("access")
export class AccessController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly users: UsersService,
    private readonly roles: RolesService
  ) {}

  // ── ອ່ານ ──
  @Get("users")
  @RequireApp("access", "VIEW")
  listUsers() {
    return listUsers(this.prisma);
  }

  @Get("roles")
  @RequireApp("access", "VIEW")
  listRoles() {
    return listRoles(this.prisma);
  }

  @Get("users/:id/access")
  @RequireApp("access", "VIEW")
  userAccess(@Param("id") id: string) {
    return getUserAccessDetail(this.prisma, id);
  }

  @Get("login-logs")
  @RequireApp("access", "VIEW")
  loginLogs(@Query("failed") failed?: string) {
    return listLoginLogs(this.prisma, failed === "1");
  }

  @Get("audit-logs")
  @RequireApp("access", "VIEW")
  auditLogs() {
    return listAuditLogs(this.prisma);
  }

  // ── ແກ້ໄຂ (OWNER) ──
  @Put("users")
  @RequireOwner()
  saveUser(@CurrentUser() actor: ApiUser, @Body() body: unknown) {
    return this.users.save(actor, body);
  }

  @Delete("users/:id")
  @RequireOwner()
  deleteUser(@CurrentUser() actor: ApiUser, @Param("id") id: string) {
    return this.users.remove(actor, id);
  }

  @Post("users/:id/force-logout")
  @HttpCode(200)
  @RequireOwner()
  forceLogout(@CurrentUser() actor: ApiUser, @Param("id") id: string) {
    return this.users.forceLogout(actor, id);
  }

  @Post("users/:id/password")
  @HttpCode(200)
  @RequireOwner()
  resetPassword(@CurrentUser() actor: ApiUser, @Param("id") id: string, @Body() body: unknown) {
    return this.users.resetPassword(actor, id, body);
  }

  @Put("users/:id/access")
  @RequireOwner()
  saveUserAccess(@CurrentUser() actor: ApiUser, @Param("id") id: string, @Body() body: unknown) {
    return this.roles.saveUserAccess(actor, id, body);
  }

  @Put("roles")
  @RequireOwner()
  saveRole(@CurrentUser() actor: ApiUser, @Body() body: unknown) {
    return this.roles.save(actor, body);
  }

  @Delete("roles/:id")
  @RequireOwner()
  deleteRole(@CurrentUser() actor: ApiUser, @Param("id") id: string) {
    return this.roles.remove(actor, id);
  }
}
