/** ຜົນຂອງ action: ສຳເລັດ ຫຼື ຂໍ້ຄວາມ error (ພາສາລາວ) ສຳລັບສະແດງໃຫ້ຜູ້ໃຊ້ */
export type ActionResult = { ok: true } | { ok: false; error: string };
