# ADR 0001: ແບ່ງໂຄດຕາມ module (1 ແອັບ = 1 folder)

- ສະຖານະ: ຮັບຮອງ
- ວັນທີ: 2026-12-08

## ບໍລິບົດ

ລະບົບກຳລັງຂະຫຍາຍຈາກ POS + ສະຕັອກ (15 ໜ້າ) ເປັນ ERP 11 ແອັບ: ຂາຍໜ້າຮ້ານ, ຂາຍສົ່ງ, ຈັດຊື້,
ຄຸ້ມຄອງສາງ, ຂົນສົ່ງ, ບັນຊີ, HR, ຜູ້ບໍລິຫານ, ຂໍ້ມູນຮ່ວມ, ຈັດການສິດ ແລະຄູ່ມື
(ເບິ່ງ [system-design.drawio](../system-design.drawio)).

ໂຄງສ້າງເກົ່າແບ່ງຕາມ "ຊະນິດໄຟລ໌": `src/actions/` 14 ໄຟລ໌ລວມກັນ, `src/lib/` ປົນກັນທັງ auth, db, i18n ແລະ logic ຂາຍ,
ແລະ `prisma/schema.prisma` ໄຟລ໌ດຽວ. ເມື່ອມີ 11 ແອັບ ຈະຊອກຍາກວ່າໄຟລ໌ໃດເປັນຂອງແອັບໃດ ແລະແອັບຕ່າງໆຈະເອີ້ນໄຟລ໌ພາຍໃນຂອງກັນ.

## ການຕັດສິນໃຈ

```
src/app/              routing ເທົ່ານັ້ນ (Next.js App Router)
src/modules/<app>/    ໂຄດຂອງແອັບນັ້ນ: actions/, components/, lib/ (+ queries/, i18n/, manual/ ໃນອະນາຄົດ)
src/modules/sales/    domain ຮ່ວມຂອງການຂາຍ (ໃຊ້ໂດຍ retail + wholesale) — ບໍ່ມີໜ້າຂອງຕົນເອງ
src/core/             ໃຊ້ຮ່ວມທຸກ module: auth/, access/, db/, i18n/, settings, currency, codes
src/components/       ui/ (shadcn), shell/ (header, sidebar…), shared/ (ໃຊ້ຫຼາຍ module)
src/lib/utils.ts      ຂອງ shadcn (`cn`) — ເກັບໄວ້ບ່ອນເດີມ ຕາມ alias ໃນ components.json
prisma/schema/        schema ແຍກຕາມ domain, base.prisma = generator + datasource
```

### ກົດການ import (ESLint `no-restricted-imports` ບັງຄັບໃນ [eslint.config.mjs](../../eslint.config.mjs))

1. ທິດທາງ: `app → modules → core`. `core` ແລະ `components` ຫ້າມ import `modules` ຫຼື `app`.
2. module ໜຶ່ງ ໃຊ້ module ອື່ນໄດ້ 3 ທາງເທົ່ານັ້ນ:
   - `@/modules/x` → `index.ts`: ຂອງທີ່ປອດໄພຝັ່ງ client (type, ຟັງຊັນລ້ວນ)
   - `@/modules/x/server` → `server.ts`: API ຝັ່ງ server ຢ່າງດຽວ (ເຊັ່ນ `moveStock(tx, …)`, `postJournal(tx, …)`)
   - `@/modules/x/actions/…`: server actions
3. ຫ້າມເຂົ້າ `lib/`, `components/`, `queries/` ຂອງ module ອື່ນໂດຍກົງ.

ເຫດຜົນທີ່ແຍກ `index.ts` ກັບ `server.ts`: client component ຕ້ອງ import `index.ts` ໄດ້ ໂດຍບໍ່ດຶງໂຄດ server
(Prisma, `server-only`) ເຂົ້າ bundle ຂອງ browser.

## ຜົນທີ່ຕາມມາ

- ໄຟລ໌ຂອງແຕ່ລະແອັບຢູ່ນຳກັນ. ການເພີ່ມແອັບໃໝ່ = ເພີ່ມ folder ໃໝ່ໃນ `src/modules/`. ESLint ກວດ folder ໃໝ່ໃຫ້ອັດຕະໂນມັດ.
- ການເອີ້ນຂ້າມ module ເຫັນໄດ້ຊັດໃນ `index.ts` / `server.ts`.
- `vitest.config.ts` ມີ alias `@` ເພື່ອໃຫ້ test ໃນ module ໃຊ້ `@/core/...` ໄດ້.

## ສິ່ງທີ່ຍັງເຫຼືອ (ໄລຍະ 0b ເປັນຕົ້ນໄປ)

- ຍ້າຍ query ຂອງ Prisma ອອກຈາກ `page.tsx` ໄປ `modules/<app>/queries/` (ຕອນນີ້ page ຍັງ query ເອງ).
- ແຍກ `StockMovement` ທີ່ຂຽນຊ້ຳໃນ sales / purchases / stock ເປັນ `moveStock()` ໃນ `modules/warehouse/server.ts` (ພ້ອມ test).
- ແຍກ `purchases.ts` ເປັນ ສ້າງ PO (purchasing) ແລະຮັບເຄື່ອງ (warehouse).
- ແຍກຄຳແປຕາມ module (`modules/<app>/i18n/`).
- ✅ (0b-2) ເພີ່ມພາສາໄທ (`core/i18n/th.ts`): ລຳດັບ ລາວ · ໄທ · ຈີນ · ອັງກິດ.
- ✅ (0b-1) App registry ຢູ່ `core/apps.ts` ແທນ `core/nav.ts`. ວາງໄວ້ໃນ core (ບໍ່ແມ່ນ `modules/*/app.ts` ຕາມແຜນເດີມ)
  ເພາະ launcher, sidebar ແລະ `proxy.ts` ຕ້ອງໃຊ້ ແລະ core ຫ້າມ import modules. ມັນເປັນຂໍ້ມູນເມນູລ້ວນ ບໍ່ມີ business logic.
