import type { NextAuthConfig } from "next-auth";

// config ส่วนที่ edge-safe (ไม่ import prisma) — ใช้ร่วมกันระหว่าง middleware และ auth.ts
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
      }
      return token;
    },
    session({ session, token }) {
      session.user.id = token.id as string;
      session.user.role = token.role;
      session.user.username = token.username;
      return session;
    },
  },
} satisfies NextAuthConfig;
