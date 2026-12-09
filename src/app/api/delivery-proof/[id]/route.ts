import { API_URL } from "@/core/api-client";

// ຮູບຫຼັກຖານການສົ່ງ — ສົ່ງຕໍ່ໄປ api (ກວດ login + ສິດແອັບຂົນສົ່ງຢູ່ທີ່ api)
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const res = await fetch(`${API_URL}/delivery/proofs/${encodeURIComponent(id)}`, {
    headers: { cookie: req.headers.get("cookie") ?? "" },
    cache: "no-store",
  });
  if (res.status === 401 || res.status === 403) return new Response("Forbidden", { status: 403 });
  if (!res.ok) return new Response("Not found", { status: 404 });
  return new Response(res.body, {
    headers: {
      "Content-Type": res.headers.get("content-type") ?? "application/octet-stream",
      "Cache-Control": "private, max-age=3600",
    },
  });
}
