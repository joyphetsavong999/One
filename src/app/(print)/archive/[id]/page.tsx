import { notFound } from "next/navigation";
import { getPrintedDoc } from "@/modules/sales/actions/printed-docs";
import { ArchiveToolbar } from "./archive-toolbar";
import { t } from "@/core/i18n/lo";

export const metadata = { title: `${t.printed.title} — ${t.appName}` };

// ເບິ່ງ/ພິມຊ້ຳ snapshot HTML ທີ່ເກັບໄວ້ — render HTML ເດີມພາຍໃນ (print) layout
// ຄລາສ Tailwind + ຟອນ Lao ຍັງໂຫຼດຄົບ ຈຶ່ງສະແດງເໝືອນຕອນພິມ
export default async function ArchivePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const doc = await getPrintedDoc(id);
  if (!doc) notFound();

  return (
    <div className="min-h-screen bg-muted print:bg-white">
      <ArchiveToolbar />
      <div className="py-6 print:py-0">
        <div dangerouslySetInnerHTML={{ __html: doc.html }} />
      </div>
    </div>
  );
}
