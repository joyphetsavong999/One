import { Body, Controller, Delete, Get, HttpCode, Param, Post, Put, UploadedFile, UseInterceptors } from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { canApp } from "@one/domain/access/permissions";
import { listCustomers, productsPage, settingsPage } from "@one/domain/master/queries";
import { FONT_MAX_BYTES, IMAGE_MAX_BYTES } from "@one/domain/master/schemas";
import { PrismaService } from "../core/prisma.service";
import { CurrentUser, RequireApp } from "../core/auth/decorators";
import type { ApiUser } from "../core/auth/session.guard";
import { CatalogService } from "./catalog.service";
import { SettingsService, type UploadedFileLike } from "./settings.service";

/** ແອັບຂໍ້ມູນຮ່ວມ. ລູກຄ້າ (ບັນທຶກ) = EDIT; ສິນຄ້າ, ໝວດ, ຫົວໜ່ວຍ, ລຶບ, ຕັ້ງຄ່າ = MANAGE */
@Controller("master")
export class MasterController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly catalog: CatalogService,
    private readonly settings: SettingsService
  ) {}

  // ── ອ່ານ ──
  /** ຕົ້ນທຶນສົ່ງອອກສະເພາະ MANAGE */
  @Get("products")
  @RequireApp("master", "VIEW")
  products(@CurrentUser() user: ApiUser) {
    return productsPage(this.prisma, canApp(user.access, "master", "MANAGE"));
  }

  @Get("customers")
  @RequireApp("master", "VIEW")
  customers() {
    return listCustomers(this.prisma);
  }

  @Get("settings")
  @RequireApp("master", "MANAGE")
  settingsPage() {
    return settingsPage(this.prisma);
  }

  // ── ສິນຄ້າ / ໝວດ / ຫົວໜ່ວຍ ──
  @Put("products")
  @RequireApp("master", "MANAGE")
  saveProduct(@Body() body: unknown) {
    return this.catalog.saveProduct(body);
  }

  @Delete("products/:id")
  @RequireApp("master", "MANAGE")
  deleteProduct(@CurrentUser() user: ApiUser, @Param("id") id: string) {
    return this.catalog.deleteProduct(user, id);
  }

  @Put("categories")
  @RequireApp("master", "MANAGE")
  saveCategory(@Body() body: unknown) {
    return this.catalog.saveName("category", body);
  }

  @Delete("categories/:id")
  @RequireApp("master", "MANAGE")
  deleteCategory(@Param("id") id: string) {
    return this.catalog.deleteCategory(id);
  }

  @Put("units")
  @RequireApp("master", "MANAGE")
  saveUnit(@Body() body: unknown) {
    return this.catalog.saveName("unit", body);
  }

  @Delete("units/:id")
  @RequireApp("master", "MANAGE")
  deleteUnit(@Param("id") id: string) {
    return this.catalog.deleteUnit(id);
  }

  // ── ລູກຄ້າ ──
  @Put("customers")
  @RequireApp("master", "EDIT")
  saveCustomer(@Body() body: unknown) {
    return this.catalog.saveCustomer(body);
  }

  @Delete("customers/:id")
  @RequireApp("master", "MANAGE")
  deleteCustomer(@Param("id") id: string) {
    return this.catalog.deleteCustomer(id);
  }

  // ── ຕັ້ງຄ່າ ──
  @Put("settings")
  @RequireApp("master", "MANAGE")
  saveSettings(@CurrentUser() user: ApiUser, @Body() body: unknown) {
    return this.settings.save(user, body);
  }

  @Post("settings/logo")
  @HttpCode(200)
  @RequireApp("master", "MANAGE")
  @UseInterceptors(FileInterceptor("file", { limits: { fileSize: IMAGE_MAX_BYTES + 1, files: 1 } }))
  saveLogo(@UploadedFile() file?: UploadedFileLike) {
    return this.settings.saveImage("shop_logo", file);
  }

  @Delete("settings/logo")
  @RequireApp("master", "MANAGE")
  removeLogo() {
    return this.settings.removeImage("shop_logo");
  }

  @Post("settings/qr")
  @HttpCode(200)
  @RequireApp("master", "MANAGE")
  @UseInterceptors(FileInterceptor("file", { limits: { fileSize: IMAGE_MAX_BYTES + 1, files: 1 } }))
  saveQr(@UploadedFile() file?: UploadedFileLike) {
    return this.settings.saveImage("payment_qr", file);
  }

  @Delete("settings/qr")
  @RequireApp("master", "MANAGE")
  removeQr() {
    return this.settings.removeImage("payment_qr");
  }

  @Post("settings/font")
  @HttpCode(200)
  @RequireApp("master", "MANAGE")
  @UseInterceptors(FileInterceptor("file", { limits: { fileSize: FONT_MAX_BYTES + 1, files: 1 } }))
  saveFont(@UploadedFile() file?: UploadedFileLike) {
    return this.settings.saveFont(file);
  }

  @Delete("settings/font")
  @RequireApp("master", "MANAGE")
  removeFont() {
    return this.settings.removeFont();
  }
}
