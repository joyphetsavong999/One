import { prisma } from "@/core/db/prisma";

// ເສີບໄຟລ໌ຟອນທີ່ຮ້ານອັບໂຫຼດເອງ — ໃຊ້ໃນ @font-face ຂອງໜ້າພິມ
export async function GET() {
  const row = await prisma.setting.findUnique({
    where: { key: "doc_font_custom" },
  });
  const m = row?.value.match(/^data:(font\/[\w+-]+);base64,(.+)$/);
  if (!m) return new Response("Not found", { status: 404 });

  return new Response(Buffer.from(m[2], "base64"), {
    headers: {
      "Content-Type": m[1],
      "Cache-Control": "private, max-age=3600",
    },
  });
}
