import { createParamDecorator, SetMetadata, type ExecutionContext } from "@nestjs/common";
import type { AppKey } from "@one/domain/apps";
import type { AccessLevel } from "@one/domain/access/permissions";
import type { ApiUser } from "./session.guard";

export const IS_PUBLIC = "isPublic";
export const REQUIRE_APP = "requireApp";

/** route ທີ່ບໍ່ຕ້ອງ login (ເຊັ່ນ health) */
export const Public = () => SetMetadata(IS_PUBLIC, true);

/** ຕ້ອງມີສິດໃນແອັບ ຢ່າງໜ້ອຍລະດັບ level — ຄືກັບ requireApp() ຂອງ web */
export const RequireApp = (app: AppKey, level: AccessLevel = "VIEW") => SetMetadata(REQUIRE_APP, [app, level]);

/** ຜູ້ໃຊ້ທີ່ login (ອ່ານສິດໃໝ່ຈາກ DB ທຸກ request) */
export const CurrentUser = createParamDecorator((_: unknown, ctx: ExecutionContext): ApiUser => {
  return ctx.switchToHttp().getRequest<{ user: ApiUser }>().user;
});
