import "next-auth";
import "next-auth/jwt";
import type { Access } from "@/core/access/permissions";

export type AppRole = "OWNER" | "ADMIN" | "STAFF";

declare module "next-auth" {
  interface User {
    role: AppRole;
    username: string;
    employeeCode: string | null;
    tokenVersion: number;
    access: Access;
  }
  interface Session {
    user: {
      id: string;
      name: string;
      role: AppRole;
      username: string;
      employeeCode: string | null;
      /** ສິດຈິງ (ອ່ານໃໝ່ຈາກ DB ທຸກ request — ຖອນສິດມີຜົນທັນທີ) */
      access: Access;
    };
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    id: string;
    role: AppRole;
    username: string;
    employeeCode: string | null;
    tokenVersion: number;
    access: Access;
  }
}
