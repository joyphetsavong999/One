import { API_URL } from "@/core/api-client";

// ໂລໂກ້ຮ້ານ — ບໍ່ຕ້ອງ login (ໃຊ້ໃນໜ້າ login ດ້ວຍ). ສົ່ງຕໍ່ໄປ api (/shop/logo)
export async function GET(req: Request) {
  const res = await fetch(`${API_URL}/shop/logo`, {
    headers: { cookie: req.headers.get("cookie") ?? "" },
    cache: "no-store",
  });
  if (!res.ok) return new Response("Not found", { status: 404 });
  return new Response(res.body, {
    headers: { "Content-Type": res.headers.get("content-type") ?? "application/octet-stream", "Cache-Control": "public, max-age=300" },
  });
}
