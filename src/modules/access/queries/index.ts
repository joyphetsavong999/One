import "server-only";
import { apiGet } from "@/core/api-client";
import type { Serialized } from "@/core/db/serialize";
import type { AuditLogRows, LoginLogRows, RoleRows, UserAccessDetail, UserRows } from "@one/domain/access/queries";

// ອ່ານຂໍ້ມູນແອັບຈັດການສິດຈາກ api (NestJS) — Date ກາຍເປັນ ISO string (Serialized)

export const listUsers = () => apiGet<Serialized<UserRows>>("/access/users");
export const listRoles = () => apiGet<Serialized<RoleRows>>("/access/roles");
export const getUserAccessDetail = (userId: string) =>
  apiGet<Serialized<UserAccessDetail>>(`/access/users/${encodeURIComponent(userId)}/access`);
export const listLoginLogs = (onlyFailed: boolean) =>
  apiGet<Serialized<LoginLogRows>>(`/access/login-logs${onlyFailed ? "?failed=1" : ""}`);
export const listAuditLogs = () => apiGet<Serialized<AuditLogRows>>("/access/audit-logs");
