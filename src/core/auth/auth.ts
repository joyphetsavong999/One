import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { encode } from "next-auth/jwt";
import authConfig from "@/core/auth/auth.config";
import { API_URL } from "@/core/api-client";
import type { Access } from "@/core/access/permissions";

// web ເປັນເຈົ້າຂອງ session (Auth.js). ການກວດລະຫັດຜ່ານ + ອ່ານສິດຈາກ DB ຢູ່ api (api/src/auth)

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

type FreshUser = {
  id: string;
  name: string;
  role: "OWNER" | "ADMIN" | "STAFF";
  username: string;
  employeeCode: string | null;
  access: Access;
};

/**
 * ຜູ້ໃຊ້ + ສິດປັດຈຸບັນຈາກ api. token ຖືກສົ່ງເປັນ Bearer (ເຂົ້າລະຫັດແບບດຽວກັບ cookie)
 * → ບໍ່ອີງ cookies() (jwt callback ຖືກເອີ້ນໃນ proxy ດ້ວຍ). 401 = ຕ້ອງອອກຈາກລະບົບ
 */
async function fetchFreshUser(id: string, tokenVersion: number): Promise<FreshUser | null> {
  const bearer = await encode({
    token: { sub: id, id, tokenVersion },
    secret: process.env.AUTH_SECRET!,
    salt: "authjs.session-token",
    maxAge: 60,
  });
  const res = await fetch(`${API_URL}/auth/me`, { headers: { authorization: `Bearer ${bearer}` }, cache: "no-store" });
  if (res.status === 401) return null;
  if (!res.ok) throw new Error(`API ${res.status}`);
  return (await res.json()) as FreshUser;
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  callbacks: {
    ...authConfig.callbacks,
    // ທຸກ request: ອ່ານສິດ + tokenVersion ໃໝ່ຈາກ DB (ຜ່ານ api)
    //  → ຖອນສິດ / ປິດບັນຊີ / ລາອອກ / ບັງຄັບອອກ ມີຜົນທັນທີ (return null = ອອກຈາກລະບົບ)
    async jwt(params) {
      const token = await authConfig.callbacks.jwt(params);
      if (params.user || !token?.id) return token;
      const fresh = await fetchFreshUser(token.id as string, (token.tokenVersion as number | undefined) ?? 0);
      if (!fresh) return null;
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
        // api ກວດລະຫັດຜ່ານ, ລັອກເມື່ອຜິດຫຼາຍຄັ້ງ, ບັນທຶກ LoginLog ແລະແຈ້ງເຕືອນ
        const res = await fetch(`${API_URL}/auth/login`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ login, password, ip: clientIp(request), userAgent: request?.headers.get("user-agent") ?? null }),
          cache: "no-store",
        });
        if (!res.ok) return null;
        const r = (await res.json()) as { ok: boolean; user?: FreshUser & { tokenVersion: number } };
        return r.ok && r.user ? r.user : null;
      },
    }),
  ],
});
