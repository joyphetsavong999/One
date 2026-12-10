import { format } from "date-fns";
import type { DocConfig } from "@/modules/sales/lib/print";
import type { ShopSettings } from "@/core/settings";
import { formatMoney, formatQty } from "@/core/currency";
import { t } from "@/core/i18n/lo";
import { A4Payments, type PrintPayments } from "./payment-summary";

export type PrintSale = {
  code: string;
  paymentStatus: "PAID" | "PARTIAL" | "UNPAID";
  subtotal: string;
  discount: string;
  total: string;
  paidAmount: string;
  /** ເງິນທອນ + ການຈ່າຍ — ມີສະເພາະບິນຂາຍ (ໃບສະເໜີລາຄາບໍ່ມີ) */
  changeLak?: string | null;
  payments?: PrintPayments["payments"];
  customerName: string | null;
  shipAddress: string | null;
  shipPhone: string | null;
  transport: string | null;
  vehicleNo: string | null;
  deliveryDate: string | null;
  note: string | null;
  createdAt: string;
  customer: { name: string; phone: string | null; address: string | null } | null;
  user: { name: string };
  items: {
    id: string;
    unitName: string;
    qty: string;
    qtyBase: string;
    unitPrice: string;
    total: string;
    weightActual?: string | null; // ນ້ຳໜັກຊັ່ງຈິງ (ຖ້າມີ → ໃຊ້ແທນນ້ຳໜັກຄິດ)
    product: { name: string; size?: string | null; weightPerUnit: string | null };
  }[];
};

/** class ຈັດວາງຕາມຄ່າ left | center | right */
function alignCls(v: string | undefined) {
  return v === "left" ? "text-left" : v === "right" ? "text-right" : "text-center";
}

/** ຈຸດໄຂ່ປາ ສຳລັບຊ່ອງທີ່ຍັງບໍ່ມີຂໍ້ມູນ (ໃຫ້ຄວາມຍາວເທົ່າກັນທຸກຊ່ອງ) */
const BLANK = "................................";

/** ປ້າຍພາສາຈີນ ພິມຄູ່ກັບລາວ (ຟອມ SKY ສອງພາສາ ລາວ+ຈີນ) */
const CN = {
  buyer: "客户名",
  address: "地址",
  phone: "电话",
  transport: "运输",
  vehicle: "车号",
  date: "日期",
  docNo: "编号",
  seller: "销售员",
  deliveryDate: "送货日期",
  product: "商品",
  size: "尺寸",
  bundles: "捆数",
  pieces: "根数",
  weightPerUnit: "根重/公斤",
  weightTotal: "总重/公斤",
  unitPrice: "单价",
  amount: "总价",
  grandTotal: "合计",
  signPayer: "付款",
  signCashier: "收款人员",
  signDeliverer: "送货员",
  signReceiver: "收货员",
  signApprover: "批准人",
};

/** ຊ່ອງເຊັນແບບຕາຕະລາງ: ຫົວຊ່ອງມີເສັ້ນຄັ່ນ, ເສັ້ນເຊັນ+ວັນທີຢູ່ລະດັບດຽວກັນທຸກຊ່ອງ */
function SignBox({
  label,
  labelCn,
  lines = 1,
  compact = false,
}: {
  label: string;
  labelCn?: string;
  lines?: number;
  compact?: boolean;
}) {
  return (
    <div className="flex flex-col">
      <div className="border-b border-black py-0.5 text-center font-medium">
        {label}
        {labelCn && <span className="ml-1 text-[9px] font-normal">{labelCn}</span>}
      </div>
      {lines === 1 ? (
        <div className={`flex flex-1 flex-col justify-end px-1 text-center ${compact ? "py-1" : "py-2"}`}>
          <div className={compact ? "h-6" : "h-10"} />
          <div>...........................</div>
          <div className="mt-1">
            {t.date}: ....../....../......
          </div>
        </div>
      ) : (
        <div className={`px-1 text-left ${compact ? "space-y-1.5 py-1" : "space-y-3 py-2"}`}>
          {Array.from({ length: lines }).map((_, i) => (
            <div key={i}>{i + 1}. ......................</div>
          ))}
        </div>
      )}
    </div>
  );
}

/** ເອກະສານຂາຍສຳລັບພິມ — ບິນຂາຍ / ໃບສົ່ງເຄື່ອງ / ໃບສະເໜີລາຄາ ໃຊ້ layout ດຽວກັນ */
export function SaleDocument({
  sale,
  settings,
  rates,
  config,
  compact: compactProp,
  currency = "LAK",
  branch = "1",
  fontSize,
}: {
  sale: PrintSale;
  settings: ShopSettings;
  rates: { THB: number; USD: number };
  config: DocConfig;
  /** ບັງຄັບໂໝດຫຍໍ້: true/false ຈາກປຸ່ມໃນ toolbar, undefined = ອັດຕະໂນມັດ (>12 ແຖວ) */
  compact?: boolean;
  /** ສະກຸນເງິນຫຼັກທີ່ສະແດງເທິງບິນ */
  currency?: "LAK" | "THB" | "USD";
  /** ຫົວສາຂາ: "1" = ຫຼັກ, "2" = ສາຂາ 2 (doc_addr2/doc_phone2) */
  branch?: "1" | "2";
  /** ປັບຂະໜາດຟອນເອກະສານຈາກແຖບພິມ (ທັບ doc_font_size ຊົ່ວຄາວ) */
  fontSize?: "xs" | "sm" | "md" | "lg" | "xl";
}) {
  // ນ້ຳໜັກ: weightPerUnit ເປັນ ກກ./ຫົວໜ່ວຍຖານ → ຄິດຕໍ່ຫົວໜ່ວຍທີ່ຂາຍ + ລວມ
  const rows = sale.items.map((item) => {
    const w = item.product.weightPerUnit
      ? Number(item.product.weightPerUnit)
      : null;
    const qty = Number(item.qty);
    const qtyBase = Number(item.qtyBase);
    // ນ້ຳໜັກຊັ່ງຈິງ (ຖ້າມີ) ໃຊ້ແທນ; ບໍ່ດັ່ງນັ້ນຄິດຈາກ ນ້ຳໜັກ/ຫົວໜ່ວຍ
    const weightTotal =
      item.weightActual != null && item.weightActual !== ""
        ? Number(item.weightActual)
        : w !== null
          ? w * qtyBase
          : null;
    // ນ້ຳໜັກ/ເສັ້ນ (ຕໍ່ຫົວໜ່ວຍຖານ): ຖ້າມີນ້ຳໜັກຈິງ → ສະເລ່ຍ, ບໍ່ດັ່ງນັ້ນ = w
    const weightPerPiece =
      weightTotal !== null && qtyBase > 0 ? weightTotal / qtyBase : w;
    // ຈ/ນມັດ: ຂາຍເປັນຫົວໜ່ວຍລວມ (qtyBase ≠ qty) → ຈຳນວນມັດ; ຂາຍເປັນຫົວໜ່ວຍຖານ → ວ່າງ
    const bundles = qtyBase !== qty ? qty : null;
    return { item, weightPerPiece, weightTotal, bundles, pieces: qtyBase };
  });
  const totalWeight = rows.reduce((sum, r) => sum + (r.weightTotal ?? 0), 0);
  const total = Number(sale.total);
  const paid = Number(sale.paidAmount);
  const outstanding = total - paid;
  const minRows = 10; // ໃຫ້ຕາຕະລາງສູງຄົງທີ່ຄືແບບຟອມ

  // ສະກຸນເງິນຫຼັກຂອງບິນ: ແປງຄ່າຈາກກີບ ຕາມເຣດ
  const curRate =
    currency === "THB" ? rates.THB : currency === "USD" ? rates.USD : 1;
  const curSym = currency === "THB" ? "฿" : currency === "USD" ? "$" : "₭";
  const curLabel =
    currency === "THB" ? "ບາດ" : currency === "USD" ? "ໂດລາ" : "ກີບ";
  const curMoney = (kip: number | string) =>
    formatMoney(curRate > 0 ? Number(kip) / curRate : Number(kip));
  const amountHdr =
    currency === "LAK"
      ? t.doc.amount
      : `${t.doc.amount.replace(/\s*[（(][^）)]*[）)]/, "")} (${curLabel})`;

  // ຫົວສາຂາ: ໃຊ້ທີ່ຢູ່/ເບີສາຂາ 2 ຖ້າເລືອກ ແລະ ມີຄ່າ, ບໍ່ດັ່ງນັ້ນໃຊ້ຫຼັກ
  const brAddr =
    branch === "2" && settings.doc_addr2 ? settings.doc_addr2 : settings.shop_address;
  const brPhone =
    branch === "2" && settings.doc_phone2 ? settings.doc_phone2 : settings.shop_phone;

  // ໝາຍເຫດທ້າຍບິນ: ຕັດເປັນຂໍ້ຕາມແຖວຫວ່າງ ຫຼື ຕາມເລກຂໍ້ "1." "2." ທີ່ພິມມາ,
  // reflow ຂໍ້ຄວາມທີ່ຖືກຕັດຫຼາຍແຖວໃນຂໍ້ດຽວກັນໃຫ້ໄຫຼເຕັມແຖວເອງ (ບໍ່ໃຫ້ເກີດຊ່ອງຫວ່າງແປກ),
  // ຕັດຄຳ "ໝາຍເຫດ:" ແລະ ເລກຂໍ້ເດີມທີ່ນຳໜ້າ (ໃສ່ເລກໃໝ່ໃຫ້ເອງ)
  const remarkParas = settings.doc_remark
    .split(/\n\s*\n|\n(?=\s*\d{1,2}[.)]\s)/)
    .map((p) =>
      p
        .replace(/\s+/g, " ")
        .replace(/^!?\s*ໝາຍເຫດ\s*[:：]?\s*/, "")
        .replace(/^\s*\d{1,2}[.)]\s*/, "")
        .trim()
    )
    .filter(Boolean);
  // ເງື່ອນໄຂຫຼາຍຂໍ້ → ບັງຄັບຊິດຊ້າຍ ໃຫ້ຂອບຊ້າຍຊື່ ອ່ານງ່າຍ (ຈັດກາງເຮັດໃຫ້ເບິ່ງຄືມີຊ່ອງຫວ່າງ);
  // ໝາຍເຫດຂໍ້ດຽວສັ້ນໆ → ຈັດຕາມຕັ້ງຄ່າ
  const remarkAlign =
    remarkParas.length > 1
      ? "text-left"
      : alignCls(settings.doc_footer_align);

  // ຮູບແບບເອກະສານຈາກຕັ້ງຄ່າ: ຟອນ / ຂະໜາດ / ຕຳແໜ່ງແຕ່ລະສ່ວນ
  const customFont =
    settings.doc_font === "custom" && !!settings.doc_font_custom_name;
  const fontCls = customFont
    ? "[font-family:DocCustomFont,var(--font-noto-sans-lao),sans-serif]"
    : settings.doc_font === "looped"
      ? "[font-family:var(--font-lao-looped),sans-serif]"
      : settings.doc_font === "serif"
        ? "[font-family:var(--font-lao-serif),serif]"
        : settings.doc_font === "sans"
          ? "font-sans"
          : "[font-family:var(--font-phetsarath),sans-serif]";
  // ລາຍການຫຼາຍກວ່າ 12 ແຖວ → ຫຍໍ້ອັດຕະໂນມັດ ໃຫ້ຈົບໃນໜ້າດຽວ (ຮອດ ~30 ແຖວ)
  const compact = compactProp ?? rows.length > 12;
  // ຂະໜາດຟອນ: ປຸ່ມ A−/A+ (fontSize) ທັບກ່ອນ, ບໍ່ດັ່ງນັ້ນໃຊ້ compact/ຕັ້ງຄ່າ
  const SIZE_MAP: Record<string, string> = {
    xs: "text-[11px] leading-snug",
    sm: "text-xs",
    md: "text-sm",
    lg: "text-base",
    xl: "text-lg",
  };
  const sizeCls = fontSize
    ? SIZE_MAP[fontSize]
    : compact
      ? "text-[11px] leading-snug"
      : SIZE_MAP[settings.doc_font_size] ?? "text-sm";
  const cellPad = compact
    ? "[&_td]:px-1 [&_td]:py-0.5 [&_th]:px-1 [&_th]:py-0.5 [&_td]:leading-tight"
    : "[&_td]:px-1.5 [&_td]:py-1 [&_th]:px-1.5 [&_th]:py-1";
  const logoRight = settings.doc_logo_pos === "right";

  return (
    <div
      className={`mx-auto max-w-[210mm] bg-white p-8 text-black print:p-0 ${sizeCls} ${fontCls}`}
    >
      {customFont && (
        <style>{`@font-face{font-family:"DocCustomFont";src:url(/api/font);font-display:swap;}`}</style>
      )}
      {/* ຫົວເອກະສານ 2 ຊັ້ນ ຄືແບບຟອມ:
          ຊັ້ນເທິງ = ຫົວຈົດໝາຍສຳນັກງານໃຫຍ່ (ຊິດຊ້າຍ) → ເສັ້ນຄັ່ນ
          ຊັ້ນລຸ່ມ = ໂລໂກ້ຄຽງຂ້າງຂໍ້ມູນຮ້ານ/ສາຂາ → ຊື່ເອກະສານກາງ */}
      <div>
        {settings.doc_header_top && (
          <div
            className={`${compact ? "pb-1.5 text-[10px]" : "pb-2 text-xs"} whitespace-pre-line border-b-2 border-black leading-tight`}
          >
            {settings.doc_header_top}
          </div>
        )}
        <div
          className={`flex items-center gap-4 ${logoRight ? "flex-row-reverse" : ""} ${settings.doc_header_top ? (compact ? "mt-1.5" : "mt-2.5") : ""}`}
        >
          {settings.shop_logo && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={settings.shop_logo}
              alt="logo"
              className={`shrink-0 object-contain ${compact ? "h-16 w-16" : "h-24 w-24"}`}
            />
          )}
          <div className={`flex-1 ${alignCls(settings.doc_header_align)}`}>
            <div
              className={`${compact ? "text-lg" : "text-xl"} whitespace-pre-line font-bold leading-tight`}
            >
              {settings.shop_name || t.appName}
            </div>
            {brAddr && (
              <div className="whitespace-pre-line leading-tight">{brAddr}</div>
            )}
            {brPhone && (
              <div className="leading-tight">
                {t.doc.phone}: {brPhone}
              </div>
            )}
            {settings.shop_email && (
              <div className="leading-tight">Email: {settings.shop_email}</div>
            )}
          </div>
        </div>
        <div className={`${alignCls(settings.doc_title_align)} ${compact ? "mt-1.5" : "mt-2.5"}`}>
          <div
            className={`${compact ? "text-base" : "text-lg"} inline-block border-b-2 border-black px-6 font-bold`}
          >
            {config.title} {config.titleCn}
          </div>
        </div>
      </div>

      {/* ຂໍ້ມູນລູກຄ້າ / ເອກະສານ */}
      <div
        className={`${compact ? "mt-2 gap-y-0.5" : "mt-4 gap-y-1"} grid grid-cols-2 gap-x-8`}
      >
        <div>
          {CN.buyer} {t.doc.buyer}:{" "}
          <b>{sale.customer?.name ?? sale.customerName ?? t.customer.walkIn}</b>
        </div>
        <div>
          {CN.date} {t.date}: {format(new Date(sale.createdAt), "dd/MM/yyyy")}
        </div>
        <div>
          {CN.address} {t.doc.address}:{" "}
          {sale.shipAddress ?? sale.customer?.address ?? BLANK}
        </div>
        <div>
          {CN.docNo} {t.doc.docNo}: <b>{sale.code}</b>
        </div>
        <div>
          {CN.phone} {t.doc.phone}: {sale.shipPhone ?? sale.customer?.phone ?? BLANK}
        </div>
        <div>
          {CN.seller} {t.doc.seller}: {sale.user.name}
        </div>
        <div>
          {CN.transport} {t.doc.transport}: {sale.transport ?? BLANK}
        </div>
        <div>
          时间 {t.doc.time}: {format(new Date(sale.createdAt), "HH:mm")}
        </div>
        <div>
          {CN.vehicle} {t.doc.vehicle}: {sale.vehicleNo ?? BLANK}
        </div>
        <div>
          {CN.deliveryDate} {t.sale.deliveryDate}:{" "}
          {sale.deliveryDate
            ? format(new Date(sale.deliveryDate), "dd/MM/yyyy")
            : BLANK}
        </div>
      </div>

      {/* ຕາຕະລາງສິນຄ້າ */}
      {/* ພິມຫຼາຍໜ້າໄດ້: ຫົວຕາຕະລາງຊ້ຳທຸກໜ້າ (thead), ແຖວບໍ່ຖືກຕັດເຄິ່ງໜ້າ */}
      <table
        className={`${compact ? "mt-2" : "mt-3"} w-full border-collapse border border-black [&_td]:border [&_td]:border-black [&_td]:whitespace-nowrap [&_th]:border [&_th]:border-black [&_tr]:break-inside-avoid ${cellPad}`}
      >
        <thead>
          {/* ຄວາມກວ້າງຖັນ: ປັບຕາມວ່າມີຖັນລາຄາຫຼືບໍ່ (ໃບສົ່ງເຄື່ອງບໍ່ມີ → ແບ່ງບ່ອນໃຫ້ຖັນນ້ຳໜັກຫຼາຍຂຶ້ນ)
              ໂໝດຫຍໍ້: ບີບຖັນຕົວເລກ ຍົກບ່ອນກວ້າງໃຫ້ຊື່ສິນຄ້າ → ຊື່ບໍ່ຫັກ 3 ແຖວ */}
          <tr className="text-center">
            <th className={compact ? "w-8" : "w-10"}>{t.doc.no}</th>
            <th>
              {t.doc.product}
              <div className="text-[9px] font-normal leading-none opacity-70">
                {CN.product}
              </div>
            </th>
            <th className={compact ? "w-14" : "w-20"}>
              ຂະໜາດ
              <div className="text-[9px] font-normal leading-none opacity-70">
                {CN.size}
              </div>
            </th>
            <th className={compact ? "w-10" : "w-14"}>
              ຈ/ນມັດ
              <div className="text-[9px] font-normal leading-none opacity-70">
                {CN.bundles}
              </div>
            </th>
            <th className={compact ? "w-10" : "w-14"}>
              ຈ/ນເສັ້ນ
              <div className="text-[9px] font-normal leading-none opacity-70">
                {CN.pieces}
              </div>
            </th>
            <th className={compact ? "w-14" : "w-20"}>
              ນ້ຳໜັກ/ເສັ້ນ
              <div className="text-[9px] font-normal leading-none opacity-70">
                {CN.weightPerUnit}
              </div>
            </th>
            <th className={compact ? "w-16" : "w-24"}>
              {t.doc.weightTotal}
              <div className="text-[9px] font-normal leading-none opacity-70">
                {CN.weightTotal}
              </div>
            </th>
            {config.showPrices && (
              <>
                <th className={compact ? "w-20" : "w-24"}>
                  {t.doc.unitPrice}
                  <div className="text-[9px] font-normal leading-none opacity-70">
                    {CN.unitPrice}
                  </div>
                </th>
                <th className={compact ? "w-24" : "w-28"}>
                  {amountHdr}
                  <div className="text-[9px] font-normal leading-none opacity-70">
                    {CN.amount}
                  </div>
                </th>
              </>
            )}
          </tr>
        </thead>
        <tbody>
          {rows.map(({ item, weightPerPiece, weightTotal, bundles, pieces }, i) => (
            <tr key={item.id}>
              <td className="text-center">{i + 1}</td>
              <td className="whitespace-normal wrap-break-word">
                {item.product.name}
              </td>
              <td className="text-center">{item.product.size ?? ""}</td>
              <td className="text-center">
                {bundles !== null ? formatQty(bundles) : ""}
              </td>
              <td className="text-center">{formatQty(pieces)}</td>
              <td className="text-right">
                {weightPerPiece !== null ? formatQty(weightPerPiece) : ""}
              </td>
              <td className="text-right">
                {weightTotal !== null ? formatQty(weightTotal) : ""}
              </td>
              {config.showPrices && (
                <>
                  <td className="text-right">
                    {pieces > 0
                      ? curMoney(Number(item.total) / pieces)
                      : curMoney(item.unitPrice)}
                  </td>
                  <td className="text-right">{curMoney(item.total)}</td>
                </>
              )}
            </tr>
          ))}
          {Array.from({ length: Math.max(minRows - rows.length, 0) }).map((_, i) => (
            <tr key={`empty-${i}`}>
              <td className="text-center">{rows.length + i + 1}</td>
              <td>&nbsp;</td>
              <td />
              <td />
              <td />
              <td />
              <td />
              {config.showPrices && (
                <>
                  <td />
                  <td />
                </>
              )}
            </tr>
          ))}
          <tr className="font-bold">
            <td colSpan={6} className="text-center">
              {t.doc.grandTotal} {CN.grandTotal}
            </td>
            <td className="text-right">
              {totalWeight > 0 ? formatQty(totalWeight) : "-"}
            </td>
            {config.showPrices && (
              <>
                <td />
                <td className="text-right">{curMoney(sale.subtotal)}</td>
              </>
            )}
          </tr>
        </tbody>
      </table>

      {/* ສ່ວນທ້າຍ: ຍອດເງິນ + ບັນຊີ — ສະຫຼັບຝັ່ງໄດ້ຕາມ doc_totals_pos, ບໍ່ຖືກຕັດເຄິ່ງໜ້າ */}
      <div
        className={`${compact ? "mt-2" : "mt-3"} grid grid-cols-2 gap-x-8 break-inside-avoid`}
      >
        <div
          className={`space-y-1 ${settings.doc_totals_pos === "left" ? "order-2" : ""}`}
        >
          {config.showBank && (
            <>
              <div>
                <b>{t.doc.paymentTerms}:</b>{" "}
                {sale.paymentStatus === "PAID" ? t.doc.termCash : t.doc.termCredit}
              </div>
              <A4Payments sale={sale} />
              {settings.bank_info && (
                <div className="flex items-start gap-2">
                  <div>
                    <b>{t.doc.bankAccounts}:</b>
                    <div className="whitespace-pre-line">{settings.bank_info}</div>
                  </div>
                  {settings.payment_qr && (
                    <div className="shrink-0 text-center">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src="/api/qr"
                        alt="QR"
                        className={compact ? "h-16 w-16 object-contain" : "h-20 w-20 object-contain"}
                      />
                      <div className={compact ? "text-[9px]" : "text-[10px]"}>
                        {t.doc.scanPay}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>
        {config.showPrices && (
          <div
            className={`space-y-0.5 ${settings.doc_totals_pos === "left" ? "order-1" : ""}`}
          >
            <div className="flex justify-between">
              <span>{t.doc.discount}</span>
              <span>{curMoney(sale.discount)} {curSym}</span>
            </div>
            <div className="flex justify-between border-b border-black font-bold">
              <span>{t.doc.netTotal} ({curLabel})</span>
              <span>{curMoney(total)} {curSym}</span>
            </div>
            {currency !== "LAK" && (
              <div className="flex justify-between">
                <span>{t.doc.netTotal} (ກີບ)</span>
                <span>{formatMoney(total)} ₭</span>
              </div>
            )}
            {currency !== "THB" && rates.THB > 0 && (
              <div className="flex justify-between">
                <span>{t.doc.netTotal} (ບາດ)</span>
                <span>{formatMoney(total / rates.THB)} ฿</span>
              </div>
            )}
            {currency !== "USD" && rates.USD > 0 && (
              <div className="flex justify-between">
                <span>{t.doc.netTotal} (ໂດລາ)</span>
                <span>{formatMoney(total / rates.USD)} $</span>
              </div>
            )}
            {outstanding > 0 && (
              <>
                <div className="flex justify-between">
                  <span>{t.doc.paid}</span>
                  <span>{curMoney(paid)} {curSym}</span>
                </div>
                <div className="flex justify-between font-bold">
                  <span>{t.doc.outstanding} ({curLabel})</span>
                  <span>{curMoney(outstanding)} {curSym}</span>
                </div>
                {currency !== "THB" && rates.THB > 0 && (
                  <div className="flex justify-between font-bold">
                    <span>{t.doc.outstanding} (ບາດ)</span>
                    <span>{formatMoney(outstanding / rates.THB)} ฿</span>
                  </div>
                )}
                {currency !== "USD" && rates.USD > 0 && (
                  <div className="flex justify-between font-bold">
                    <span>{t.doc.outstanding} (ໂດລາ)</span>
                    <span>{formatMoney(outstanding / rates.USD)} $</span>
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </div>

      {/* ໝາຍເຫດ — ຫົວຂໍ້ + ເງື່ອນໄຂແຍກຂໍ້ ໃຫ້ອ່ານງ່າຍ ບໍ່ຕິດກັນເປັນກ້ອນ */}
      {remarkParas.length > 0 && (
        <div
          className={`${compact ? "mt-2 p-1.5 text-[10px]" : "mt-3 p-2.5 text-xs"} border border-black break-inside-avoid leading-relaxed`}
        >
          <div className={`mb-1 font-bold ${remarkAlign}`}>{t.note}</div>
          <div className={compact ? "space-y-0.5" : "space-y-1"}>
            {remarkParas.map((p, i) => (
              <div key={i} className="flex gap-1.5">
                {remarkParas.length > 1 && (
                  <span className="shrink-0 font-medium">{i + 1}.</span>
                )}
                <span className={`flex-1 break-all ${remarkAlign}`}>{p}</span>
              </div>
            ))}
          </div>
        </div>
      )}
      {sale.note && (
        <div className="mt-2 text-xs">
          {t.note}: {sale.note}
        </div>
      )}

      {/* ຊ່ອງເຊັນ — ຕາຕະລາງກອບຄົບ ຊ່ອງເທົ່າກັນ, ຍ້າຍໄປໜ້າໃໝ່ທັງກ້ອນ ຖ້າບ່ອນເຫຼືອບໍ່ພໍ */}
      <div
        className={`${compact ? "mt-3 text-[10px]" : "mt-6 text-xs"} grid break-inside-avoid divide-x divide-black border border-black ${config.showPaySignatures ? "grid-cols-5" : "grid-cols-3"}`}
      >
        {config.showPaySignatures && (
          <>
            <SignBox label={t.doc.signPayer} labelCn={CN.signPayer} compact={compact} />
            <SignBox label={t.doc.signCashier} labelCn={CN.signCashier} compact={compact} />
          </>
        )}
        <SignBox label={t.doc.signDeliverer} labelCn={CN.signDeliverer} lines={3} compact={compact} />
        <SignBox label={t.doc.signReceiver} labelCn={CN.signReceiver} compact={compact} />
        <div className="flex flex-col">
          <div className="border-b border-black py-0.5 text-center font-medium">
            {t.doc.signApprover}
            <span className="ml-1 text-[9px] font-normal">{CN.signApprover}</span>
          </div>
          <div className={`px-1 text-left ${compact ? "space-y-1.5 py-1" : "space-y-3 py-2"}`}>
            <div>{t.doc.signWarehouse}: ..................</div>
            <div>{t.doc.signChecker}: ..................</div>
          </div>
        </div>
      </div>
    </div>
  );
}
