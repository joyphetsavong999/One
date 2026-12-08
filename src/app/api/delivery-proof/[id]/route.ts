import { auth } from "@/core/auth/auth";
import { canApp } from "@/core/access/permissions";
import { prisma } from "@/core/db/prisma";

// ຮູບຫຼັກຖານການສົ່ງ — ຕ້ອງມີສິດໃນແອັບຂົນສົ່ງ
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!session?.user || !canApp(session.user.access, "delivery", "VIEW")) {
    return new Response("Forbidden", { status: 403 });
  }
  const { id } = await params;
  const proof = await prisma.deliveryProof.findUnique({ where: { id } });
  if (!proof) return new Response("Not found", { status: 404 });
  return new Response(Buffer.from(proof.data), {
    headers: { "Content-Type": proof.mimeType, "Cache-Control": "private, max-age=3600" },
  });
}
