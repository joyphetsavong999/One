import {
  ForbiddenException,
  Injectable,
  UnauthorizedException,
  type CanActivate,
  type ExecutionContext,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import type { Request } from "express";
import { getToken } from "@auth/core/jwt";
import type { AppKey } from "@one/domain/apps";
import { loadAuthUser } from "@one/domain/access/load";
import { canApp, type Access, type AccessLevel } from "@one/domain/access/permissions";
import { PrismaService } from "../prisma.service";
import { IS_PUBLIC, REQUIRE_ANY_APP, REQUIRE_APP, REQUIRE_OWNER } from "./decorators";

export type ApiUser = {
  id: string;
  name: string;
  username: string;
  role: "OWNER" | "ADMIN" | "STAFF";
  employeeCode: string | null;
  employeeId: string | null;
  access: Access;
};

type SessionToken = { id?: string; tokenVersion?: number };

/** ອ່ານ session ຂອງ Auth.js (cookie ດຽວກັບ web, ຫຼື Bearer) ດ້ວຍ AUTH_SECRET ໂຕດຽວກັນ */
async function readToken(req: Request): Promise<SessionToken | null> {
  const headers = new Headers();
  for (const [k, v] of Object.entries(req.headers)) {
    if (typeof v === "string") headers.set(k, v);
    else if (Array.isArray(v)) headers.set(k, v.join(", "));
  }
  const secret = process.env.AUTH_SECRET;
  if (!secret) throw new Error("AUTH_SECRET is not set");
  // http (LAN) ໃຊ້ "authjs.session-token", https ໃຊ້ "__Secure-authjs.session-token"
  for (const secureCookie of [false, true]) {
    const token = await getToken({ req: { headers }, secret, secureCookie }).catch(() => null);
    if (token) return token as SessionToken;
  }
  return null;
}

/**
 * Guard ຂອງທຸກ route: ຕ້ອງ login → ອ່ານຜູ້ໃຊ້ + ສິດໃໝ່ຈາກ DB ທຸກ request
 * (ຄືກັບ jwt callback ຂອງ web: ປິດບັນຊີ / ລາອອກ / ບັງຄັບອອກ ມີຜົນທັນທີ) → ກວດ @RequireApp / @RequireAnyApp / @RequireOwner
 */
@Injectable()
export class SessionGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const targets = [ctx.getHandler(), ctx.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, targets)) return true;

    const req = ctx.switchToHttp().getRequest<Request & { user?: ApiUser }>();
    const token = await readToken(req);
    if (!token?.id) throw new UnauthorizedException();
    const user = await loadAuthUser(this.prisma, { id: token.id });
    if (!user || !user.canLogin || user.tokenVersion !== (token.tokenVersion ?? 0)) {
      throw new UnauthorizedException();
    }
    req.user = { id: user.id, name: user.name, username: user.username, role: user.role, employeeCode: user.employeeCode, employeeId: user.employeeId, access: user.access };

    const need = this.reflector.getAllAndOverride<[AppKey, AccessLevel] | undefined>(REQUIRE_APP, targets);
    if (need && !canApp(user.access, need[0], need[1])) throw new ForbiddenException();
    const any = this.reflector.getAllAndOverride<[AppKey, AccessLevel][] | undefined>(REQUIRE_ANY_APP, targets);
    if (any && !any.some(([app, level]) => canApp(user.access, app, level))) throw new ForbiddenException();
    if (this.reflector.getAllAndOverride<boolean>(REQUIRE_OWNER, targets) && !user.access.owner) throw new ForbiddenException();
    return true;
  }
}
