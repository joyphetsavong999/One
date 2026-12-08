import "server-only";
import { prisma } from "@/core/db/prisma";

export function listExpenses() {
  return prisma.expense.findMany({
    include: { user: { select: { name: true } } },
    orderBy: { date: "desc" },
    take: 300,
  });
}
