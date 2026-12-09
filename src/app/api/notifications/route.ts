import { auth } from "@/core/auth/auth";
import { APPS, type AppKey } from "@/core/apps";
import { prisma } from "@/core/db/prisma";

// GET /api/notifications?app=retail → ແຈ້ງເຕືອນຂອງຜູ້ໃຊ້ປັດຈຸບັນ ສະເພາະແອັບນັ້ນ (ກະດິ່ງ poll ທຸກ 60 ວິນາທີ)
export async function GET(req: Request) {
  const session = await auth();
  if (!session?.user) return Response.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const app = new URL(req.url).searchParams.get("app");
  if (!app || !APPS.some((a) => a.key === app)) {
    return Response.json({ error: "BAD_APP" }, { status: 400 });
  }
  const where = { userId: session.user.id, app: app as AppKey };
  const [unread, items] = await Promise.all([
    prisma.notification.count({ where: { ...where, readAt: null } }),
    prisma.notification.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: 20,
      select: { id: true, type: true, title: true, link: true, readAt: true, createdAt: true },
    }),
  ]);
  return Response.json(
    { unread, items },
    { headers: { "Cache-Control": "no-store" } }
  );
}
