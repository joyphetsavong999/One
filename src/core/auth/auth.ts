import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import { prisma } from "@/core/db/prisma";
import authConfig from "@/core/auth/auth.config";
import {
  isLoginLocked,
  recordLoginFail,
  recordLoginSuccess,
} from "@/core/auth/login-rate-limit";

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  providers: [
    Credentials({
      credentials: {
        username: {},
        password: {},
      },
      async authorize(credentials) {
        const username = credentials?.username as string | undefined;
        const password = credentials?.password as string | undefined;
        if (!username || !password) return null;

        // ກັນເດົາລະຫັດຜ່ານ: ຖ້າຜິດຫຼາຍຄັ້ງ → ລັອກຊົ່ວຄາວ
        const key = username.toLowerCase();
        if (isLoginLocked(key)) return null;

        const user = await prisma.user.findUnique({ where: { username } });
        if (!user || !user.isActive) {
          recordLoginFail(key);
          return null;
        }

        const ok = await bcrypt.compare(password, user.passwordHash);
        if (!ok) {
          recordLoginFail(key);
          return null;
        }

        recordLoginSuccess(key);
        return {
          id: user.id,
          name: user.name,
          role: user.role,
          username: user.username,
        };
      },
    }),
  ],
});
