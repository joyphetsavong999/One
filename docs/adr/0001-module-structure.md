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

## ສະຖານະຫຼັງໄລຍະ 0b (2026-12-08)

- ✅ query ຂອງ Prisma ອອກຈາກ `page.tsx` ທັງໝົດໃນ `src/app/(app)/(apps)` → `modules/<app>/queries/`.
  ລາຍການທີ່ຫຼາຍແອັບໃຊ້ຮ່ວມ (ສິນຄ້າ, ລູກຄ້າ, ໝວດ) ຢູ່ `modules/master/server.ts`.
  ຍົກເວັ້ນ: route handlers (`src/app/api/*`), ໜ້າພິມ (`src/app/(print)`) ແລະ launcher ຍັງ query ເອງ — ເປັນຊັ້ນ shell/IO ບາງໆ.
- ✅ ການປ່ຽນສະຕັອກທຸກບ່ອນຜ່ານ `modules/warehouse/server.ts`: `moveStock`, `moveStockMany`, `setStockCount`, `receiveStock`
  (ຕົ້ນທຶນສະເລ່ຍ = `weightedAverageCost` ມີ unit test). ແຈ້ງເຕືອນສະຕັອກຕ່ຳກໍຢູ່ບ່ອນນີ້.
- ✅ `purchases.ts` ເຫຼືອແຕ່ logic ຂອງໃບສັ່ງຊື້; ສະຕັອກ/ຕົ້ນທຶນຕອນຮັບເຂົ້າ ຢູ່ warehouse.
  (ໜ້າຮັບເຄື່ອງແຍກໄປແອັບສາງ ຈະເຮັດພ້ອມ PO ໃນໄລຍະ 1)
- ✅ (0b-2) ພາສາໄທ (`core/i18n/th.ts`): ລຳດັບ ລາວ · ໄທ · ຈີນ · ອັງກິດ.
- ✅ (0b-1) App registry ຢູ່ `core/apps.ts` (ບໍ່ແມ່ນ `modules/*/app.ts` ຕາມແຜນເດີມ)
  ເພາະ launcher, sidebar ແລະ `proxy.ts` ຕ້ອງໃຊ້ ແລະ core ຫ້າມ import modules. ເປັນຂໍ້ມູນເມນູລ້ວນ ບໍ່ມີ business logic.
- ❎ **ບໍ່ແຍກຄຳແປໄປ `modules/<app>/i18n/`** (ປ່ຽນຈາກແຜນ): `useT()`/`getT()` ຢູ່ core ແລະທຸກ component ໃຊ້,
  ຖ້າ core ຕ້ອງລວມຄຳແປຈາກ modules ຈະຂັດກົດ "core ຫ້າມ import modules". ຄຳແປຢູ່ `core/i18n/{lo,th,zh,en}.ts`
  ແບ່ງເປັນ section ຕາມແອັບ (`access`, `notify`, `sale`, …) ແລະ TypeScript ກວດວ່າທຸກພາສາມີ key ຄົບ.
  ຖ້າໄຟລ໌ໃຫຍ່ເກີນ ໃຫ້ແຍກເປັນໄຟລ໌ຕາມ section ພາຍໃນ `core/i18n/<lang>/` ແທນ.

## ກົດເພີ່ມເຕີມທີ່ໄດ້ຈາກໄລຍະ 0b

- ຂໍ້ມູນທີ່ສົ່ງໄປ client ຕ້ອງກັ່ນຕອງຕາມສິດ **ຢູ່ຝັ່ງ server** (query / page) — ການເຊື່ອງໃນໜ້າຈໍບໍ່ພຽງພໍ.
  ຕົວຢ່າງ: ລາຍການສິນຄ້າທີ່ໃຊ້ຮ່ວມ `omit` ຕົ້ນທຶນ; ລາຍງານເປັນ 0 ກຳໄລ ຖ້າບໍ່ມີ `exec.viewProfit`.
- ການກະທຳສຳຄັນ ບັນທຶກ `audit()` ໃນ transaction ດຽວກັນກັບການປ່ຽນແປງ.
- ເຫດການທີ່ຄວນແຈ້ງເຕືອນ ເອີ້ນ `notify()` ໃນ transaction ດຽວກັນ; ຂໍ້ຄວາມແປຕາມ `type` ຕອນສະແດງ.

## ສະຖານະຫຼັງໄລຍະ 1–5 (2026-12-10)

- module ໃໝ່: `accounting` (server.ts = `postJournal`, `reverseRef`, ຕົວສ້າງແຖວບັນຊີ, `ACC`), `delivery`, `hr`, `manual`.
  ທຸກ module ທີ່ມີເຫດການເງິນ ລົງບັນຊີຜ່ານ `@/modules/accounting/server` ເທົ່ານັ້ນ — ບໍ່ຂຽນ `journal_entries` ເອງ.
- `nextEmployeeCode` ຍ້າຍໄປ `core/employee-code.ts` ເພາະ `access` ແລະ `hr` ໃຊ້ຮ່ວມ (module ຫ້າມ import `lib/` ຂອງກັນ).
- `exec` ອ່ານຂໍ້ມູນຂ້າມແອັບດ້ວຍ Prisma ໂດຍກົງ (ອ່ານຢ່າງດຽວ, ບໍ່ມີ business logic) ສຳລັບ dashboard ແລະຕົວເລກໃນ launcher.
- ແອັບທີ່ທຸກຄົນເປີດໄດ້ ກຳນົດດ້ວຍ `everyone: true` ໃນ `core/apps.ts` (ຕອນນີ້ມີແຕ່ຄູ່ມື).
- ຄູ່ມືເກັບເປັນ Markdown ໃນ `modules/manual/content.ts` (ພາສາລາວ) render ດ້ວຍ renderer ຂະໜາດນ້ອຍ ບໍ່ໃຊ້ HTML ດິບ.
- server action ທີ່ຮັບໄຟລ໌ (ຮູບຫຼັກຖານການສົ່ງ, ໃບບິນຜູ້ສະໜອງ) ຮັບ `FormData`, ຫຍໍ້ຮູບຝັ່ງ browser ກ່ອນ (`core/compress-image.ts`) ແລະເກັບໃນ DB ເພື່ອຕິດ backup.
