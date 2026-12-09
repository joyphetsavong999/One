import type { Dict } from "@/core/i18n/lo";
import type { AccessLevel } from "@/core/access/permissions";

export const LEVELS: AccessLevel[] = ["VIEW", "EDIT", "MANAGE"];

export function levelLabel(t: Dict, level: AccessLevel | null | undefined): string {
  if (level === "VIEW") return t.access.levelVIEW;
  if (level === "EDIT") return t.access.levelEDIT;
  if (level === "MANAGE") return t.access.levelMANAGE;
  return t.access.levelNone;
}

export function permissionLabel(t: Dict, permission: string): string {
  if (permission === "exec.viewProfit") return t.access.permViewProfit;
  if (permission === "retail.priceCheck") return t.access.permPriceCheck;
  return permission;
}
