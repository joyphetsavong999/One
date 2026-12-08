import { prisma } from "@/core/db/prisma";

// ເສີບຮູບ QR ຈ່າຍເງິນ — ໃຊ້ໃນໜ້າຕັ້ງຄ່າ ແລະ ໜ້າພິມ (ຫຼັງ login ເທົ່ານັ້ນ)
export async function GET() {
  const row = await prisma.setting.findUnique({ where: { key: "payment_qr" } });
  const m = row?.value.match(/^data:(image\/[\w.+-]+);base64,(.+)$/);
  if (!m) return new Response("Not found", { status: 404 });

  return new Response(Buffer.from(m[2], "base64"), {
    headers: {
      "Content-Type": m[1],
      "Cache-Control": "public, max-age=300",
    },
  });
}
