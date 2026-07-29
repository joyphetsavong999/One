import type { KeyboardEvent } from "react";

/**
 * ກົດ Enter ໃນຊ່ອງກรอก → ຍ້າຍໄປຊ່ອງຖັດໄປ (ແທນການ submit ທັນທີ)
 * ໃສ່ onKeyDown={enterAdvance} ໃສ່ div ທີ່ຄຸມຊ່ອງກรอกໃນຟອມ
 * - textarea: ປ່ອຍໃຫ້ Enter ຂຶ້ນແຖວໃໝ່ຕາມປົກກະຕິ
 * - Shift+Enter / ປຸ່ມ / checkbox / radio: ບໍ່ແຕະ
 */
export function enterAdvance(e: KeyboardEvent<HTMLElement>) {
  if (e.key !== "Enter" || e.shiftKey) return;
  const target = e.target as HTMLElement;
  const tag = target.tagName;
  if (tag !== "INPUT") return; // ສະເພາະຊ່ອງ input ແຖວດຽວ
  const type = (target as HTMLInputElement).type;
  if (type === "checkbox" || type === "radio" || type === "submit") return;

  e.preventDefault();
  const fields = Array.from(
    e.currentTarget.querySelectorAll<HTMLElement>(
      'input:not([disabled]):not([type="hidden"]), textarea:not([disabled])'
    )
  ).filter((el) => el.offsetParent !== null);
  const idx = fields.indexOf(target);
  const next = idx >= 0 ? fields[idx + 1] : undefined;
  if (next) {
    next.focus();
    (next as HTMLInputElement).select?.();
  }
}
