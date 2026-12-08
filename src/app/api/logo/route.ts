import { prisma } from "@/core/db/prisma";

// ເສີບໂລໂກ້ຮ້ານ — ບໍ່ຕ້ອງ login (ໃຊ້ໃນໜ້າ login ດ້ວຍ)
export async function GET() {
  const row = await prisma.setting.findUnique({ where: { key: "shop_logo" } });
  const m = row?.value.match(/^data:(image\/[\w.+-]+);base64,(.+)$/);
  if (!m) return new Response("Not found", { status: 404 });

  return new Response(Buffer.from(m[2], "base64"), {
    headers: {
      "Content-Type": m[1],
      "Cache-Control": "public, max-age=300",
    },
  });
}
