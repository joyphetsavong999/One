import { auth } from "@/core/auth/auth";
import { prisma } from "@/core/db/prisma";

// เสิร์ฟไฟล์แนบใบบิลผู้สะหนอง — เฉพาะ OWNER/ADMIN (สิทธิ์เดียวกับหน้ารับเครื่องเข้า)
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await auth();
  const role = session?.user.role;
  if (role !== "OWNER" && role !== "ADMIN") {
    return new Response("Forbidden", { status: 403 });
  }

  const { id } = await params;
  const attachment = await prisma.purchaseAttachment.findUnique({
    where: { id },
  });
  if (!attachment) return new Response("Not found", { status: 404 });

  return new Response(Buffer.from(attachment.data), {
    headers: {
      "Content-Type": attachment.mimeType,
      "Content-Disposition": `inline; filename="${encodeURIComponent(attachment.filename)}"`,
      "Cache-Control": "private, max-age=3600",
    },
  });
}
