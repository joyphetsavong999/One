import type { NextAuthConfig } from "next-auth";

// config ພື້ນຖານ (ບໍ່ import prisma). ການອ່ານສິດຈາກ DB ຢູ່ auth.ts
export default {
  // self-host ในร้าน (LAN/localhost) — ไม่ตั้งค่านี้ auth() จะคืน null ตอน production
  trustHost: true,
  pages: { signIn: "/login" },
  session: { strategy: "jwt" },
  providers: [],
  callbacks: {
    jwt({ token, user }) {
      if (user) {
        token.id = user.id ?? "";
        token.role = user.role;
        token.username = user.username;
        token.employeeCode = user.employeeCode;
        token.tokenVersion = user.tokenVersion;
        token.access = user.access;
      }
      return token;
    },
    session({ session, token }) {
      session.user.id = token.id as string;
      session.user.role = token.role;
      session.user.username = token.username;
      session.user.employeeCode = token.employeeCode ?? null;
      session.user.access = token.access;
      return session;
    },
  },
} satisfies NextAuthConfig;
