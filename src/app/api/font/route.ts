import { API_URL } from "@/core/api-client";

// ສົ່ງຕໍ່ໄປ api (/shop/font) — ຮູບ / ຟອນທີ່ຮ້ານອັບໂຫຼດ ເກັບໃນການຕັ້ງຄ່າ
export async function GET(req: Request) {
  const res = await fetch(`${API_URL}/shop/font`, {
    headers: { cookie: req.headers.get("cookie") ?? "" },
    cache: "no-store",
  });
  if (!res.ok) return new Response("Not found", { status: 404 });
  return new Response(res.body, {
    headers: { "Content-Type": res.headers.get("content-type") ?? "application/octet-stream", "Cache-Control": "private, max-age=3600" },
  });
}
