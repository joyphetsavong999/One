"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, Minimize2, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DOC_CONFIG, DOC_TYPES, type DocType } from "@/modules/sales/lib/print";
import { savePrintedDoc } from "@/modules/sales/actions/printed-docs";
import { t } from "@/core/i18n/lo";

const CURRENCIES: { code: string; label: string }[] = [
  { code: "LAK", label: "ກີບ" },
  { code: "THB", label: "ບາດ" },
  { code: "USD", label: "ໂດລາ" },
];

/** ແຖບເຄື່ອງມືເທິງໜ້າພິມ — ຈະບໍ່ຖືກພິມອອກ (print:hidden) */
export function PrintToolbar({
  basePath,
  active,
  types = DOC_TYPES,
  autoCompact = false,
  showCurrency = false,
  hasBranch2 = false,
  showFontSize = false,
  defaultFontSize = "md",
  saveKind,
  saveId,
}: {
  basePath: string; // ເຊັ່ນ /sales/xxx/print
  active: DocType;
  types?: DocType[];
  /** ຄ່າອັດຕະໂນມັດເມື່ອບໍ່ໄດ້ກົດປຸ່ມ (ລາຍການ >12 ແຖວ) — ໃຫ້ປຸ່ມສະແດງສະຖານະຖືກຕ້ອງ */
  autoCompact?: boolean;
  /** ສະແດງປຸ່ມເລືອກສະກຸນເງິນ (ກີບ/ບາດ/ໂດລາ) */
  showCurrency?: boolean;
  /** ມີທີ່ຢູ່ສາຂາ 2 ໃນຕັ້ງຄ່າ → ສະແດງປຸ່ມສະຫຼັບຫົວສາຂາ */
  hasBranch2?: boolean;
  /** ສະແດງປຸ່ມ A− / A+ ປັບຂະໜາດຟອນເອກະສານ */
  showFontSize?: boolean;
  /** ຂະໜາດຟອນເລີ່ມຕົ້ນ (doc_font_size) ເມື່ອຍັງບໍ່ໄດ້ກົດ A−/A+ */
  defaultFontSize?: string;
  /** ເກັບສຳເນົາເອກະສານຕອນພິມ: SALE=ບິນຂາຍ, QUOTE=ໃບສະເໜີລາຄາ (ບໍ່ໃສ່ = ບໍ່ເກັບ) */
  saveKind?: "SALE" | "QUOTE";
  /** id ຂອງບິນ/ໃບສະເໜີ — ໃຊ້ຄູ່ກັບ saveKind */
  saveId?: string;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const compactParam = searchParams.get("compact");
  const compactOn = compactParam !== null ? compactParam === "1" : autoCompact;
  const curOn = searchParams.get("cur") || "LAK";
  const branchOn = searchParams.get("branch") === "2";
  const FONT_LEVELS = ["xs", "sm", "md", "lg", "xl"];
  const fsIdx = Math.max(
    0,
    FONT_LEVELS.indexOf(searchParams.get("fs") ?? defaultFontSize)
  );

  // ກົດພິມ: ເກັບ snapshot HTML ຂອງເອກະສານກ່ອນ (fire-and-forget) ແລ້ວຄ່ອຍພິມ
  const handlePrint = () => {
    if (saveKind && saveId) {
      const node = document.getElementById("print-capture");
      if (node) {
        const variant = `${curOn}|${branchOn ? "2" : "1"}|${FONT_LEVELS[fsIdx]}`;
        savePrintedDoc({
          kind: saveKind,
          id: saveId,
          docType: active,
          variant,
          html: node.outerHTML,
        }).catch((err) => console.warn("savePrintedDoc failed", err));
      }
    }
    window.print();
  };

  // ?autoprint=1 (ພິມຈາກ POS ຜ່ານກອບທີ່ເບິ່ງບໍ່ເຫັນ): ລໍຟອນ ແລ້ວພິມ + ເກັບສຳເນົາ 1 ຄັ້ງ.
  // ພິມແລ້ວແຈ້ງໜ້າແມ່ (POS) ໃຫ້ລຶບກອບອອກ
  const autoPrinted = useRef(false);
  const autoprint = searchParams.get("autoprint") === "1";
  useEffect(() => {
    if (!autoprint || autoPrinted.current) return;
    autoPrinted.current = true;
    const done = () => window.parent?.postMessage({ type: "one:printed" }, window.location.origin);
    window.addEventListener("afterprint", done, { once: true });
    document.fonts.ready.then(() => handlePrint());
    // eslint-disable-next-line react-hooks/exhaustive-deps -- ພິມຄັ້ງດຽວຕອນເປີດໜ້າ
  }, [autoprint]);

  // ສ້າງ URL ໃໝ່ໂດຍຮັກສາ param ເດີມໄວ້ ແລ້ວທັບສະເພາະທີ່ສົ່ງມາ (null = ລົບ)
  const withParams = (over: Record<string, string | null>) => {
    const sp = new URLSearchParams(searchParams.toString());
    for (const [k, v] of Object.entries(over)) {
      if (v === null) sp.delete(k);
      else sp.set(k, v);
    }
    return `${basePath}?${sp.toString()}`;
  };

  return (
    <div className="sticky top-0 z-10 flex flex-wrap items-center gap-2 border-b bg-background p-3 print:hidden">
      <Button variant="ghost" size="sm" onClick={() => router.back()}>
        <ArrowLeft className="size-4" />
        {t.back}
      </Button>
      <div className="flex gap-1">
        {types.map((type) => (
          <Button
            key={type}
            asChild
            size="sm"
            variant={type === active ? "default" : "outline"}
          >
            <Link href={withParams({ type })}>{DOC_CONFIG[type].title}</Link>
          </Button>
        ))}
      </div>

      {active !== "receipt" && (
        <Button
          asChild
          size="sm"
          variant={compactOn ? "default" : "outline"}
          title={t.doc.fitOnePage}
        >
          <Link href={withParams({ compact: compactOn ? "0" : "1" })}>
            <Minimize2 className="size-4" />
            {t.doc.fitOnePage}
          </Link>
        </Button>
      )}

      {showCurrency && active !== "receipt" && (
        <div className="flex gap-1">
          {CURRENCIES.map((c) => (
            <Button
              key={c.code}
              asChild
              size="sm"
              variant={curOn === c.code ? "default" : "outline"}
            >
              <Link href={withParams({ cur: c.code === "LAK" ? null : c.code })}>
                {c.label}
              </Link>
            </Button>
          ))}
        </div>
      )}

      {hasBranch2 && active !== "receipt" && (
        <Button asChild size="sm" variant={branchOn ? "default" : "outline"}>
          <Link href={withParams({ branch: branchOn ? null : "2" })}>
            {branchOn ? "ສາຂາ 2" : "ຫົວຫຼັກ"}
          </Link>
        </Button>
      )}

      {showFontSize && active !== "receipt" && (
        <div className="flex gap-1" title="ຂະໜາດຟອນເອກະສານ">
          <Button asChild size="sm" variant="outline">
            <Link href={withParams({ fs: FONT_LEVELS[Math.max(0, fsIdx - 1)] })}>
              <span className="text-xs">ก</span>−
            </Link>
          </Button>
          <Button asChild size="sm" variant="outline">
            <Link
              href={withParams({
                fs: FONT_LEVELS[Math.min(FONT_LEVELS.length - 1, fsIdx + 1)],
              })}
            >
              <span className="text-base">ก</span>+
            </Link>
          </Button>
        </div>
      )}

      <Button size="sm" className="ml-auto" onClick={handlePrint}>
        <Printer className="size-4" />
        {t.print}
      </Button>
    </div>
  );
}
