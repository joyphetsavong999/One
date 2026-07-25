import { t } from "@/lib/i18n/lo";

/** ຊະນິດເອກະສານພິມຈາກການຂາຍ — A4 ໃຊ້ layout ດຽວກັນ, receipt ເປັນໃບບິນຫຍໍ້ 80mm */
export type DocType = "invoice" | "general" | "delivery" | "quote" | "receipt";

export type DocConfig = {
  title: string;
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
    showPrices: true,
    showBank: true,
    showPaySignatures: true,
  },
  general: {
    title: t.doc.general,
    showPrices: true,
    showBank: true,
    showPaySignatures: true,
  },
  delivery: {
    title: t.doc.delivery,
    showPrices: false,
    showBank: false,
    showPaySignatures: false,
  },
  quote: {
    title: t.doc.quote,
    showPrices: true,
    showBank: true,
    showPaySignatures: true,
  },
  receipt: {
    title: t.doc.receipt,
    showPrices: true,
    showBank: false,
    showPaySignatures: false,
  },
};

export function isDocType(value: string | undefined): value is DocType {
  return !!value && DOC_TYPES.includes(value as DocType);
}
