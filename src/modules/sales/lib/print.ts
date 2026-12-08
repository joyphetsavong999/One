import { t } from "@/core/i18n/lo";

/** ຊະນິດເອກະສານພິມຈາກການຂາຍ — A4 ໃຊ້ layout ດຽວກັນ, receipt ເປັນໃບບິນຫຍໍ້ 80mm */
export type DocType = "invoice" | "general" | "delivery" | "quote" | "receipt";

export type DocConfig = {
  title: string;
  titleCn: string; // ຊື່ເອກະສານພາສາຈີນ (ພິມຄູ່ກັບລາວ)
  showPrices: boolean; // ຄໍລຳລາຄາ + ສ່ວນຫຼຸດ + ຍອດເຫຼືອ
  showBank: boolean; // ບັນຊີທະນາຄານ + ເງື່ອນໄຂຊຳລະ
  showPaySignatures: boolean; // ຊ່ອງເຊັນຜູ້ຊຳລະ/ຜູ້ຮັບເງິນ
};

export const DOC_TYPES: DocType[] = [
  "invoice",
  "general",
  "delivery",
  "quote",
  "receipt",
];

export const DOC_CONFIG: Record<DocType, DocConfig> = {
  invoice: {
    title: t.doc.invoice,
    titleCn: "销售单",
    showPrices: true,
    showBank: true,
    showPaySignatures: true,
  },
  general: {
    title: t.doc.general,
    titleCn: "销售单",
    showPrices: true,
    showBank: true,
    showPaySignatures: true,
  },
  delivery: {
    title: t.doc.delivery,
    titleCn: "送货单",
    showPrices: false,
    showBank: false,
    showPaySignatures: false,
  },
  quote: {
    title: t.doc.quote,
    titleCn: "报价单",
    showPrices: true,
    showBank: true,
    showPaySignatures: true,
  },
  receipt: {
    title: t.doc.receipt,
    titleCn: "收据",
    showPrices: true,
    showBank: false,
    showPaySignatures: false,
  },
};

export function isDocType(value: string | undefined): value is DocType {
  return !!value && DOC_TYPES.includes(value as DocType);
}
