// ຄົ້ນຫາລູກຄ້າດ້ວຍຊື່ ຫຼືເບີໂທ (pure — ໃຊ້ຮ່ວມໜ້າເວັບ ແລະ api)

/** ເບີໂທເປັນຕົວເລກລ້ວນ: ຕັດຍະຫວ່າງ/ຂີດ, +856 → 0 (020 5555 1234 = +856 20 5555 1234 = 02055551234) */
export function normalizePhone(phone: string | null | undefined): string {
  const d = (phone ?? "").replace(/\D/g, "");
  return d.startsWith("856") ? `0${d.slice(3)}` : d;
}

/** ຄຳຄົ້ນກົງກັບລູກຄ້າບໍ່: ທຸກຄຳຕ້ອງພົບໃນຊື່ (ບໍ່ສົນໂຕພິມໃຫຍ່-ນ້ອຍ) ຫຼືຄຳຄົ້ນທີ່ເປັນຕົວເລກພົບໃນເບີໂທ */
export function matchCustomer(q: string, c: { name: string; phone: string | null }): boolean {
  const query = q.trim().toLowerCase();
  if (!query) return true;
  const digits = query.replace(/[\s\-+().]/g, "");
  if (/^\d{3,}$/.test(digits)) {
    const phone = normalizePhone(c.phone);
    const qd = normalizePhone(digits);
    if (phone && (phone.includes(digits) || phone.includes(qd))) return true;
  }
  const name = c.name.toLowerCase();
  return query.split(/\s+/).every((w) => name.includes(w));
}

/** ຂໍ້ຄວາມທີ່ພິມໃນຊ່ອງຄົ້ນຫາ → ຄ່າເລີ່ມຕົ້ນຂອງຟອມລູກຄ້າໃໝ່ (ຕົວເລກ = ເບີໂທ, ນອກນັ້ນ = ຊື່) */
export function quickCustomerPrefill(q: string): { name: string; phone: string } {
  const t = q.trim();
  return /^[\d\s\-+().]{6,}$/.test(t) ? { name: "", phone: t } : { name: t, phone: "" };
}
