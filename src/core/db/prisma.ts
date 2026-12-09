import type { PrismaClient } from "@/generated/prisma/client";
import { createPrisma } from "@one/domain/db";

const globalForPrisma = globalThis as unknown as { prisma: PrismaClient };

export const prisma = globalForPrisma.prisma ?? createPrisma();

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;
