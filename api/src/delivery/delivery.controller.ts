import { Body, Controller, Delete, Get, HttpCode, NotFoundException, Param, Post, Put, Res, UploadedFile, UseInterceptors } from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import type { Response } from "express";
import { getBoard, listTrips, listVehicles, myTrips, activeTripCount } from "@one/domain/delivery/queries";
import { PrismaService } from "../core/prisma.service";
import { CurrentUser, RequireApp } from "../core/auth/decorators";
import type { ApiUser } from "../core/auth/session.guard";
import { MAX_PROOF } from "@one/domain/delivery/schemas";
import { TripsService, type ProofFile } from "./trips.service";
import { VehiclesService } from "./vehicles.service";

/**
 * ແອັບຂົນສົ່ງ. ຜົນຂອງ action = { ok, error } (HTTP 200) ຄືກັບ server action ເດີມ;
 * 401 = ບໍ່ໄດ້ login, 403 = ບໍ່ມີສິດ.
 */
@Controller("delivery")
export class DeliveryController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly trips: TripsService,
    private readonly vehicles: VehiclesService
  ) {}

  // ── ອ່ານ ──
  @Get("board")
  @RequireApp("delivery", "VIEW")
  board() {
    return getBoard(this.prisma);
  }

  @Get("trips")
  @RequireApp("delivery", "VIEW")
  listTrips() {
    return listTrips(this.prisma);
  }

  @Get("my-trips")
  @RequireApp("delivery", "EDIT")
  myTrips(@CurrentUser() user: ApiUser) {
    return myTrips(this.prisma, user.id);
  }

  @Get("vehicles")
  @RequireApp("delivery", "VIEW")
  listVehicles() {
    return listVehicles(this.prisma);
  }

  @Get("active-count")
  @RequireApp("delivery", "VIEW")
  async activeCount() {
    return { count: await activeTripCount(this.prisma) };
  }

  /** ຮູບຫຼັກຖານການສົ່ງ */
  @Get("proofs/:id")
  @RequireApp("delivery", "VIEW")
  async proof(@Param("id") id: string, @Res() res: Response) {
    const proof = await this.prisma.deliveryProof.findUnique({ where: { id } });
    if (!proof) throw new NotFoundException();
    res.set({ "Content-Type": proof.mimeType, "Cache-Control": "private, max-age=3600" });
    res.send(Buffer.from(proof.data));
  }

  // ── ຖ້ຽວ ──
  @Post("trips")
  @HttpCode(200)
  @RequireApp("delivery", "EDIT")
  createTrip(@CurrentUser() user: ApiUser, @Body() body: unknown) {
    return this.trips.create(user, body);
  }

  @Post("trips/:id/start")
  @HttpCode(200)
  @RequireApp("delivery", "EDIT")
  startTrip(@CurrentUser() user: ApiUser, @Param("id") id: string) {
    return this.trips.start(user, id);
  }

  @Post("trips/:id/cancel")
  @HttpCode(200)
  @RequireApp("delivery", "MANAGE")
  cancelTrip(@CurrentUser() user: ApiUser, @Param("id") id: string) {
    return this.trips.cancel(user, id);
  }

  /** multipart: receiverName + photo (ບໍ່ບັງຄັບ) */
  @Post("stops/:id/deliver")
  @HttpCode(200)
  @RequireApp("delivery", "EDIT")
  @UseInterceptors(FileInterceptor("photo", { limits: { fileSize: MAX_PROOF + 1, files: 1 } }))
  deliverStop(
    @CurrentUser() user: ApiUser,
    @Param("id") id: string,
    @Body() body: { receiverName?: string },
    @UploadedFile() photo?: ProofFile
  ) {
    return this.trips.deliver(user, id, body?.receiverName, photo);
  }

  @Post("stops/:id/fail")
  @HttpCode(200)
  @RequireApp("delivery", "EDIT")
  failStop(@CurrentUser() user: ApiUser, @Param("id") id: string, @Body() body: unknown) {
    return this.trips.fail(user, id, body);
  }

  // ── ລົດ ──
  @Put("vehicles")
  @RequireApp("delivery", "MANAGE")
  saveVehicle(@CurrentUser() user: ApiUser, @Body() body: unknown) {
    return this.vehicles.save(user, body);
  }

  @Post("vehicles/costs")
  @HttpCode(200)
  @RequireApp("delivery", "EDIT")
  addCost(@CurrentUser() user: ApiUser, @Body() body: unknown) {
    return this.vehicles.addCost(user, body);
  }

  @Delete("vehicles/costs/:id")
  @RequireApp("delivery", "MANAGE")
  deleteCost(@CurrentUser() user: ApiUser, @Param("id") id: string) {
    return this.vehicles.deleteCost(user, id);
  }
}
