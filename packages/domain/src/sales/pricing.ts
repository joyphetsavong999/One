// ສູດລາຄາຕາມລະດັບ (pure — ໃຊ້ຮ່ວມ POS, ໜ້າກວດລາຄາ ແລະ api). ບໍ່ import prisma

export type Tier = "RETAIL" | "WHOLESALE_CASH" | "WHOLESALE_CREDIT" | "PROJECT";

/** ລະດັບລາຄາທີ່ໜ້າຮ້ານໃຊ້ໄດ້. ໜ້າຮ້ານບໍ່ຂາຍລາຄາໂຄງການ */
export const RETAIL_TIERS = ["RETAIL", "WHOLESALE_CASH", "WHOLESALE_CREDIT"] as const;
export type RetailTier = (typeof RETAIL_TIERS)[number];

/** ລະດັບຂອງລູກຄ້າ → ລະດັບທີ່ໃຊ້ໃນໜ້າຮ້ານ: ລູກຄ້າໂຄງການ = ລາຄາຂາຍຍ່ອຍ */
export function retailTierOf(tier: Tier | null | undefined): RetailTier {
  return tier === "WHOLESALE_CASH" || tier === "WHOLESALE_CREDIT" ? tier : "RETAIL";
}

/** ຂໍ້ມູນສິນຄ້າທີ່ສູດລາຄາຕ້ອງໃຊ້ (ເງິນເປັນ string ຫຼື number, ຄືກັບ Serialized) */
export type PriceSource = {
  baseUnitId: string;
  sellPrice: string | number;
  priceWsCash: string | number | null;
  priceWsCredit: string | number | null;
  priceProject: string | number | null;
  units: { unitId: string; factor: string | number; sellPrice: string | number }[];
};

function tierBaseOf(p: PriceSource, tier: Tier): string | number | null {
  if (tier === "WHOLESALE_CASH") return p.priceWsCash;
  if (tier === "WHOLESALE_CREDIT") return p.priceWsCredit;
  if (tier === "PROJECT") return p.priceProject;
  return null;
}

/** ລາຄາ/ຫົວໜ່ວຍຖານ ຕາມລະດັບລາຄາ (ບໍ່ຕັ້ງລະດັບນັ້ນ = ໃຊ້ຂາຍຍ່ອຍ) */
export function basePriceFor(p: PriceSource, tier: Tier): string {
  return String(tierBaseOf(p, tier) ?? p.sellPrice);
}

/** ລາຄາ/ຫົວໜ່ວຍທີ່ເລືອກ: ຍ່ອຍໃຊ້ລາຄາຫົວໜ່ວຍໂດຍກົງ, ລະດັບອື່ນຄິດ = ຖານ × factor */
export function unitPriceFor(p: PriceSource, unitId: string, tier: Tier): string {
  if (unitId === p.baseUnitId) return basePriceFor(p, tier);
  const pu = p.units.find((u) => u.unitId === unitId);
  if (!pu) return basePriceFor(p, tier);
  if (tier === "RETAIL") return String(pu.sellPrice);
  const tierBase = tierBaseOf(p, tier);
  if (tierBase == null) return String(pu.sellPrice);
  return String(Number(tierBase) * Number(pu.factor));
}

export type PriceCell = { price: number; fallback: boolean };
export type PriceRow = { unitId: string; factor: number; prices: Record<RetailTier, PriceCell> };

/**
 * ຕາຕະລາງລາຄາ: ຫົວໜ່ວຍຖານ + ທຸກຫົວໜ່ວຍ × ລະດັບທີ່ໜ້າຮ້ານໃຊ້.
 * fallback = ລະດັບນັ້ນບໍ່ໄດ້ຕັ້ງລາຄາ → ໃຊ້ລາຄາຂາຍຍ່ອຍ
 */
export function priceTable(p: PriceSource): PriceRow[] {
  const rows: { unitId: string; factor: number }[] = [
    { unitId: p.baseUnitId, factor: 1 },
    ...p.units
      .filter((u) => u.unitId !== p.baseUnitId)
      .map((u) => ({ unitId: u.unitId, factor: Number(u.factor) }))
      .sort((a, b) => a.factor - b.factor),
  ];
  return rows.map((r) => {
    const prices = {} as Record<RetailTier, PriceCell>;
    for (const tier of RETAIL_TIERS) {
      prices[tier] = {
        price: Number(unitPriceFor(p, r.unitId, tier)),
        fallback: tier !== "RETAIL" && tierBaseOf(p, tier) == null,
      };
    }
    return { ...r, prices };
  });
}
