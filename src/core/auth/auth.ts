import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import { prisma } from "@/core/db/prisma";
import authConfig from "@/core/auth/auth.config";
import { findUserIdByLogin, loadAuthUser } from "@/core/access/load";
import { notify } from "@/core/notify";
import {
  isLoginLocked,
  recordLoginFail,
  recordLoginSuccess,
} from "@/core/auth/login-rate-limit";

/** IP ຂອງຜູ້ໃຊ້ (ຖ້າຢູ່ຫຼັງ proxy ເອົາຈາກ header) — ໃຊ້ບັນທຶກ LoginLog ເທົ່ານັ້ນ */
function clientIp(request: Request | undefined): string | null {
  const h = request?.headers;
  if (!h) return null;
  return (
    h.get("cf-connecting-ip") ??
    h.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    h.get("x-real-ip") ??
    null
  );
}

async function logLogin(
  codeTried: string,
  userId: string | null,
  success: boolean,
  request: Request | undefined
) {
  await prisma.loginLog
    .create({
      data: {
        codeTried: codeTried.slice(0, 100),
        userId,
        success,
        ip: clientIp(request),
        userAgent: request?.headers.get("user-agent")?.slice(0, 300) ?? null,
      },
    })
    .catch(() => {}); // ບັນທຶກບໍ່ໄດ້ ບໍ່ຄວນກັນການ login
}

/** ລະຫັດດຽວກັນ login ຜິດຄົບ 5 ຄັ້ງໃນ 15 ນາທີ → ແຈ້ງເຕືອນຜູ້ດູແລ (ສິດ MANAGE ໃນແອັບຈັດການສິດ) */
const FAILED_ALERT_AT = 5;
async function alertRepeatedFailures(login: string) {
  try {
    const since = new Date(Date.now() - 15 * 60 * 1000);
    const fails = await prisma.loginLog.count({
      where: { codeTried: login.slice(0, 100), success: false, createdAt: { gte: since } },
    });
    if (fails === FAILED_ALERT_AT) {
      await notify(prisma, {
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

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  callbacks: {
    ...authConfig.callbacks,
    // ທຸກ request: ອ່ານສິດ + tokenVersion ໃໝ່ຈາກ DB
    //  → ຖອນສິດ / ປິດບັນຊີ / ລາອອກ / ບັງຄັບອອກ ມີຜົນທັນທີ (return null = ອອກຈາກລະບົບ)
    async jwt(params) {
      const token = await authConfig.callbacks.jwt(params);
      if (params.user || !token?.id) return token;
      const fresh = await loadAuthUser({ id: token.id });
      if (!fresh || !fresh.canLogin || fresh.tokenVersion !== (token.tokenVersion ?? 0)) {
        return null;
      }
      token.name = fresh.name;
      token.role = fresh.role;
      token.username = fresh.username;
      token.employeeCode = fresh.employeeCode;
      token.access = fresh.access;
      return token;
    },
  },
  providers: [
    Credentials({
      credentials: {
        username: {}, // ລະຫັດພະນັກງານ (ເຊັ່ນ E-001) ຫຼື username (ຊ່ວງປ່ຽນຜ່ານ)
        password: {},
      },
      async authorize(credentials, request) {
        const login = (credentials?.username as string | undefined)?.trim();
        const password = credentials?.password as string | undefined;
        if (!login || !password) return null;

        // ກັນເດົາລະຫັດຜ່ານ: ຖ້າຜິດຫຼາຍຄັ້ງ → ລັອກຊົ່ວຄາວ
        const key = login.toLowerCase();
        if (isLoginLocked(key)) {
          await logLogin(login, null, false, request);
          return null;
        }

        const userId = await findUserIdByLogin(login);
        const user = userId ? await loadAuthUser({ id: userId }) : null;
        const ok =
          !!user && user.canLogin && (await bcrypt.compare(password, user.passwordHash));
        await logLogin(login, user?.id ?? null, ok, request);
        if (!user || !ok) {
          recordLoginFail(key);
          await alertRepeatedFailures(login);
          return null;
        }

        recordLoginSuccess(key);
        return {
          id: user.id,
          name: user.name,
          role: user.role,
          username: user.username,
          employeeCode: user.employeeCode,
          tokenVersion: user.tokenVersion,
          access: user.access,
        };
      },
    }),
  ],
});
