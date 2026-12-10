import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient, type Prisma } from "./generated/prisma/client";

// ຊະນິດ DB ທີ່ໃຊ້ຮ່ວມ: ຟັງຊັນໃນ domain ຮັບ db/tx ເປັນ argument (ບໍ່ມີ prisma ໂຕ global)
export type Tx = Prisma.TransactionClient;
export type Db = Tx | PrismaClient;

/** ສ້າງ PrismaClient (Postgres ຜ່ານ driver adapter) — ແຕ່ລະແອັບ (web / api) ສ້າງຂອງຕົນເອງ */
export function createPrisma(connectionString = process.env.DATABASE_URL): PrismaClient {
  return new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
}
