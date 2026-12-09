import "server-only";

// Public API ຝັ່ງ server ຂອງ module warehouse — ໂຕຈິງຢູ່ packages/domain (ໃຊ້ຮ່ວມກັບ api).
// module ອື່ນ (sales) ປ່ຽນສະຕັອກຜ່ານບ່ອນນີ້; ຟັງຊັນທັງໝົດຮັບ tx ເປັນ argument.
export * from "@one/domain/warehouse/stock";
