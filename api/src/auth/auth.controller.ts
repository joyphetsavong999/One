import { Body, Controller, Get, HttpCode, Post } from "@nestjs/common";
import { CurrentUser, Public } from "../core/auth/decorators";
import type { ApiUser } from "../core/auth/session.guard";
import { AuthService } from "./auth.service";

@Controller("auth")
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  /**
   * ກວດລະຫັດຜ່ານສຳລັບ login ຂອງ web (Auth.js authorize). ບໍ່ຕ້ອງ login —
   * api ຟັງແຕ່ 127.0.0.1 ຈຶ່ງມີແຕ່ server ຂອງ Next ທີ່ເອີ້ນໄດ້. ມີລັອກເມື່ອຜິດຫຼາຍຄັ້ງ
   */
  @Post("login")
  @Public()
  @HttpCode(200)
  login(@Body() body: unknown) {
    return this.auth.login(body);
  }

  /** ຜູ້ໃຊ້ + ສິດປັດຈຸບັນ (guard ອ່ານຈາກ DB ແລະກວດ tokenVersion ແລ້ວ) — jwt callback ຂອງ web ເອີ້ນທຸກ request */
  @Get("me")
  me(@CurrentUser() user: ApiUser) {
    return user;
  }
}
