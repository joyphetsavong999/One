import "server-only";
import { prisma } from "@/core/db/prisma";
import * as domain from "@one/domain/access/load";

// ໂຕຈິງຢູ່ packages/domain — ບ່ອນນີ້ຜູກກັບ prisma ຂອງ web
export type { AuthUser } from "@one/domain/access/load";
export const loadAuthUser = (where: { id: string } | { username: string }) => domain.loadAuthUser(prisma, where);
export const findUserIdByLogin = (login: string) => domain.findUserIdByLogin(prisma, login);
