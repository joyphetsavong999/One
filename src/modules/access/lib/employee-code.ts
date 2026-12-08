/** ລະຫັດພະນັກງານຖັດໄປ: E-000, E-001 … (ຕໍ່ຈາກເລກສູງສຸດທີ່ມີ, ບໍ່ສົນລະຫັດທີ່ບໍ່ແມ່ນຮູບແບບ E-nnn) */
export function nextEmployeeCode(existing: string[]): string {
  let max = -1;
  for (const code of existing) {
    const m = /^E-(\d+)$/.exec(code.trim().toUpperCase());
    if (m) max = Math.max(max, Number(m[1]));
  }
  const n = max + 1;
  return `E-${String(n).padStart(3, "0")}`;
}

/** ກຸ່ມສິດທີ່ migration ສ້າງໃຫ້ (ໃຊ້ຄູ່ກັບ role ເດີມ ADMIN/STAFF ຈົນກວ່າໜ້າຈັດການສິດຈະພ້ອມ) */
export const LEGACY_ROLE_GROUP = {
  ADMIN: "role_manager",
  STAFF: "role_sales_staff",
} as const;
