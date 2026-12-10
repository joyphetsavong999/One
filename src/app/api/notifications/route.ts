import { API_URL } from "@/core/api-client";

// GET /api/notifications?app=retail → ແຈ້ງເຕືອນຂອງຜູ້ໃຊ້ປັດຈຸບັນ ສະເພາະແອັບນັ້ນ (ກະດິ່ງ poll ທຸກ 60 ວິນາທີ) — ສົ່ງຕໍ່ໄປ api
export async function GET(req: Request) {
  const app = new URL(req.url).searchParams.get("app") ?? "";
  const res = await fetch(`${API_URL}/notifications?app=${encodeURIComponent(app)}`, {
    headers: { cookie: req.headers.get("cookie") ?? "" },
    cache: "no-store",
  });
  if (res.status === 401) return Response.json({ error: "UNAUTHORIZED" }, { status: 401 });
  if (res.status === 400) return Response.json({ error: "BAD_APP" }, { status: 400 });
  if (!res.ok) return Response.json({ error: "API" }, { status: 502 });
  return Response.json(await res.json(), { headers: { "Cache-Control": "no-store" } });
}
