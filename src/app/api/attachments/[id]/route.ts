import { API_URL } from "@/core/api-client";

// ໄຟລ໌ແນບໃບບິນຜູ້ສະໜອງ — ສົ່ງຕໍ່ໄປ api (ກວດ login + ສິດ VIEW ໃນແອັບຈັດຊື້ ຢູ່ທີ່ api)
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const res = await fetch(`${API_URL}/purchasing/attachments/${encodeURIComponent(id)}`, {
    headers: { cookie: req.headers.get("cookie") ?? "" },
    cache: "no-store",
  });
  if (res.status === 401 || res.status === 403) return new Response("Forbidden", { status: 403 });
  if (!res.ok) return new Response("Not found", { status: 404 });
  const headers = new Headers({ "Cache-Control": "private, max-age=3600" });
  for (const h of ["content-type", "content-disposition"]) {
    const v = res.headers.get(h);
    if (v) headers.set(h, v);
  }
  return new Response(res.body, { headers });
}
