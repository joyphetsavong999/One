import { Injectable } from "@nestjs/common";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { findUserIdByLogin, loadAuthUser } from "@one/domain/access/load";
import type { Access } from "@one/domain/access/permissions";
import { isLoginLocked, recordLoginFail, recordLoginSuccess } from "@one/domain/access/login-rate-limit";
import { notify } from "@one/domain/notify";
import { PrismaService } from "../core/prisma.service";

const loginSchema = z.object({
  login: z.string().trim().min(1),
  password: z.string().min(1),
  ip: z.string().nullable().optional(), // ຈາກ web (header ຂອງ browser) — ໃຊ້ບັນທຶກ LoginLog ເທົ່ານັ້ນ
  userAgent: z.string().nullable().optional(),
});

export type LoginUser = {
  id: string;
  name: string;
  role: "OWNER" | "ADMIN" | "STAFF";
  username: string;
  employeeCode: string | null;
  tokenVersion: number;
  access: Access;
};

/** ລະຫັດດຽວກັນ login ຜິດຄົບ 5 ຄັ້ງໃນ 15 ນາທີ → ແຈ້ງເຕືອນຜູ້ດູແລ (ສິດ MANAGE ໃນແອັບຈັດການສິດ) */
const FAILED_ALERT_AT = 5;

/** ກວດລະຫັດຜ່ານ (web ເປັນເຈົ້າຂອງ session ຂອງ Auth.js — api ກວດ + ບັນທຶກ) */
@Injectable()
export class AuthService {
  constructor(private readonly prisma: PrismaService) {}

  private async logLogin(codeTried: string, userId: string | null, success: boolean, ip?: string | null, userAgent?: string | null) {
    await this.prisma.loginLog
      .create({
        data: {
          codeTried: codeTried.slice(0, 100),
          userId,
          success,
          ip: ip ?? null,
          userAgent: userAgent?.slice(0, 300) ?? null,
        },
      })
      .catch(() => {}); // ບັນທຶກບໍ່ໄດ້ ບໍ່ຄວນກັນການ login
  }

  private async alertRepeatedFailures(login: string) {
    try {
      const since = new Date(Date.now() - 15 * 60 * 1000);
      const fails = await this.prisma.loginLog.count({
        where: { codeTried: login.slice(0, 100), success: false, createdAt: { gte: since } },
      });
      if (fails === FAILED_ALERT_AT) {
        await notify(this.prisma, {
          app: "access",
          level: "MANAGE",
          type: "login.failed",
          subject: login.slice(0, 100),
          link: "/access/login-history?failed=1",
        });
      }
    } catch {
      // ແຈ້ງເຕືອນບໍ່ໄດ້ ບໍ່ຄວນກະທົບການ login
    }
  }

  async login(input: unknown): Promise<{ ok: true; user: LoginUser } | { ok: false }> {
    const parsed = loginSchema.safeParse(input);
    if (!parsed.success) return { ok: false };
    const { login, password, ip, userAgent } = parsed.data;

    // ກັນເດົາລະຫັດຜ່ານ: ຖ້າຜິດຫຼາຍຄັ້ງ → ລັອກຊົ່ວຄາວ
    const key = login.toLowerCase();
    if (isLoginLocked(key)) {
      await this.logLogin(login, null, false, ip, userAgent);
      return { ok: false };
    }

    const userId = await findUserIdByLogin(this.prisma, login);
    const user = userId ? await loadAuthUser(this.prisma, { id: userId }) : null;
    const ok = !!user && user.canLogin && (await bcrypt.compare(password, user.passwordHash));
    await this.logLogin(login, user?.id ?? null, ok, ip, userAgent);
    if (!user || !ok) {
      recordLoginFail(key);
      await this.alertRepeatedFailures(login);
      return { ok: false };
    }

    recordLoginSuccess(key);
    return {
      ok: true,
      user: {
        id: user.id,
        name: user.name,
        role: user.role,
        username: user.username,
        employeeCode: user.employeeCode,
        tokenVersion: user.tokenVersion,
        access: user.access,
      },
    };
  }
}
