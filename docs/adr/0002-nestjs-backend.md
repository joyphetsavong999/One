# ADR 0002: ຫຼັງບ້ານ NestJS (ຍ້າຍເທື່ອລະແອັບ)

- ສະຖານະ: **ຍ້າຍຄົບແລ້ວ** ທັງ 11 ແອັບ ແລະສ່ວນກາງ (login, ແຈ້ງເຕືອນ, ການຕັ້ງຄ່າ/ຮູບຮ້ານ, launcher). Next ບໍ່ເຊື່ອມຕໍ່ຖານຂໍ້ມູນອີກແລ້ວ: ທຸກການອ່ານ/ຂຽນ DB ຢູ່ api.
- ວັນທີ: 2026-12-09

## ບໍລິບົດ

ກ່ອນໜ້ານີ້ ວຽກຫຼັງບ້ານທັງໝົດຢູ່ໃນ Next.js (Server Actions + queries ໃນ `src/modules/*`).
ເຈົ້າຂອງໂປຣເຈັກຕັດສິນໃຫ້ຫຼັງບ້ານໃຊ້ **NestJS** ເພື່ອໃຫ້ມີ API ແທ້. API ນີ້ຈະຮອງຮັບແອັບມືຖື
ແລະລະບົບພາຍນອກໃນອະນາຄົດ, ແລະແຍກໜ້າທີ່ຂອງໜ້າຈໍອອກຈາກຫຼັງບ້ານ.

ເງື່ອນໄຂ:
- ໃຊ້ຖານຂໍ້ມູນ ແລະ Prisma schema ເດີມ
- login ດຽວກັນ
- ໜ້າຈໍ React ບໍ່ຕ້ອງແກ້
- ຍ້າຍເທື່ອລະແອັບ ໂດຍທີ່ລະບົບທີ່ຮ້ານໃຊ້ຢູ່ບໍ່ສະດຸດ

## ການຕັດສິນໃຈ

```
Browser ──► Next.js (ໜ້າຈໍ + BFF) ──HTTP 127.0.0.1──► NestJS (api/) ──Prisma──► PostgreSQL
                       └────────── packages/domain (ໂຄດຮ່ວມ) ──────────┘
```

1. **`api/`: NestJS 11** ເປັນ npm workspace (`@one/api`).
   - ຟັງຢູ່ `127.0.0.1:4000` (`API_PORT`, `API_HOST`). ບໍ່ເປີດສູ່ LAN ຫຼືອິນເຕີເນັດ.
   - ແຕ່ລະແອັບເປັນ Nest module ໜຶ່ງ: `controller` + `service`.
   - Build ດ້ວຍ Nest CLI (webpack): bundle ໂຄດຂອງ api + `packages/domain`, ສ່ວນ `node_modules` ເປັນ external.
2. **Next ເປັນ BFF:**
   - server actions/queries ຂອງແອັບທີ່ຍ້າຍແລ້ວ ກາຍເປັນໂຕເອີ້ນ api ບາງໆ (`src/core/api-client.ts`).
   - signature ຄືເດີມ, ແລະ `revalidatePath` ຍັງຢູ່ຝັ່ງ Next.
   - api ຕອບ 401/403 → BFF throw ຄືກັບ `requireApp()` ເດີມ.
3. **Login ດຽວກັນ:**
   - Next (Auth.js) ຍັງເປັນເຈົ້າຂອງ session (cookie). ການກວດລະຫັດຜ່ານຢູ່ api: `authorize()` ເອີ້ນ `POST /auth/login`
     (`@Public`, ມີລັອກເມື່ອຜິດຫຼາຍຄັ້ງ, ບັນທຶກ LoginLog, ແຈ້ງເຕືອນເມື່ອຜິດ 5 ຄັ້ງ). api ຟັງແຕ່ 127.0.0.1 ຈຶ່ງມີແຕ່ Next ທີ່ເອີ້ນໄດ້.
   - jwt callback ຂອງ Next ເອີ້ນ `GET /auth/me` ທຸກ request ໂດຍເຂົ້າລະຫັດ token ເປັນ Bearer (ບໍ່ອີງ `cookies()`
     ເພາະ callback ຖືກເອີ້ນໃນ proxy ດ້ວຍ). 401 → ອອກຈາກລະບົບ.
   - BFF ສົ່ງ cookie session ຕໍ່ໃຫ້ api. `SessionGuard` ຂອງ api ຖອດລະຫັດ cookie (ຫຼື Bearer) ດ້ວຍ `getToken()` ຂອງ `@auth/core/jwt` ແລະ `AUTH_SECRET` ໂຕດຽວກັນ.
   - ຈາກນັ້ນອ່ານຜູ້ໃຊ້ + ສິດໃໝ່ຈາກ DB ທຸກ request ແລະກວດ `tokenVersion`. ຜົນ: ຖອນສິດ ຫຼືບັງຄັບອອກ ມີຜົນທັນທີ.
   - `@RequireApp(app, level)` ໃຊ້ແທນ `requireApp()`, `@RequireAnyApp([app, level], …)` ໃຊ້ແທນ `requireAnyApp()` (ເຊັ່ນ ຮັບເຄື່ອງ: ສາງ ຫຼື ຈັດຊື້), ແລະ `@RequireOwner()` ໃຊ້ແທນ `requireOwner()`. ທຸກ route ຕ້ອງ login ຍົກເວັ້ນ `@Public()`.
4. **`packages/domain`: ໂຄດທີ່ສອງຝັ່ງໃຊ້ຮ່ວມ** (ບໍ່ຂຶ້ນກັບ Next ຫຼື Nest):
   - Prisma client (generate ມາທີ່ນີ້, `moduleFormat = "cjs"`)
   - permissions, access-load, audit, notify, codes
   - accounting posting (`postJournal`)
   - delivery: trip, queries (read model), schemas (Zod)
   - hr: payroll (ຄິດໄລ່ເງິນເດືອນ), employee-code, queries, schemas
   - accounting: journal, posting, statements (ງົບການເງິນ), range, queries, schemas
   - warehouse: stock (`moveStock`, `receiveStock`, `setStockCount`), costing — ຍ້າຍມາກ່ອນເພາະ PO ຮັບເຄື່ອງໃຊ້
   - purchasing: po, orders (ສ້າງ PO), queries, schemas · master: pickers (ຕົວເລືອກສິນຄ້າ/ລູກຄ້າ) · warehouse: stock, costing, count, queries, schemas · sales: reserved (ຈຳນວນທີ່ໃບສັ່ງຂາຍຈອງ), record (recordSale — ບັນທຶກບິນ), schema, inputs, documents (ຂໍ້ມູນພິມ) · retail: shift, summary, queries · wholesale: order, queries, schemas
   - access: queries, schemas · master: queries, schemas · settings (ການຕັ້ງຄ່າຮ້ານ) · apps (`APP_KEYS`)

   - exec: queries (ພາບລວມ, ລາຍງານ, ຕົວເລກ launcher) · notifications · access: login-rate-limit

   ທຸກຟັງຊັນຮັບ `db`/`tx` ເປັນ argument (ບໍ່ມີ prisma ໂຕ global). web ໃຊ້ພຽງ type ແລະຟັງຊັນລ້ວນ (ຄິດໄລ່, schema)
   ຜ່ານ alias `@one/domain/*` — ບໍ່ມີ `src/core/db/prisma.ts` ອີກແລ້ວ.
5. **api ເປັນຜູ້ຕັດສິນວ່າໃຜເຫັນຫຍັງ:**
   - ເງິນເດືອນສົ່ງອອກສະເພາະຜູ້ມີສິດ MANAGE.
   - ລົງເວລາ ແລະລາພັກຂອງຄົນອື່ນ ເຫັນສະເພາະຜູ້ມີສິດ MANAGE.
   - ຂໍ້ມູນ "ຂອງຕົນເອງ" ໃຊ້ຜູ້ໃຊ້ຈາກ session. api ບໍ່ຮັບ userId ຫຼື employeeId ຈາກ client.
6. **ຂໍ້ມູນທີ່ສົ່ງກັບເປັນ JSON:** Date ແລະ Decimal ກາຍເປັນ string. ຝັ່ງ web ໃຊ້ type `Serialized<T>` (`src/core/db/serialize.ts`).
   ສິ່ງທີ່ສົ່ງເປັນ JSON ບໍ່ໄດ້ (ເຊັ່ນ `Map`) ໃຫ້ຄິດໄລ່ທີ່ api ແລ້ວສົ່ງຜົນ (ເຊັ່ນ ງົບການເງິນ).
7. **ຜົນຂອງ action** ເປັນ `{ ok, error }` (HTTP 200), ຄືກັບ `ActionResult` ເດີມ. ຂໍ້ຄວາມ error ເປັນພາສາລາວຄືເກົ່າ.
8. **Migration ຍັງເປັນຂອງ root** (`prisma/`): schema ມີແຫຼ່ງດຽວ.
9. **ຂະໜາດ body:** api ຮັບ JSON ໄດ້ສູງສຸດ 5MB (`api/src/main.ts`), ພໍສຳລັບສຳເນົາເອກະສານພິມ (HTML ສູງສຸດ 3MB). Server action ຂອງ Next ຮັບໄດ້ 4MB.

## ຜົນທີ່ຕາມມາ

- ຕ້ອງແລ່ນ 2 process: `npm run dev` ແລະ `npm start` ແລ່ນທັງສອງດ້ວຍ concurrently. ທີ່ຮ້ານໃຫ້ໃຊ້ PM2/systemd.
- Transaction ທີ່ຂ້າມແອັບ (ເຊັ່ນ ຂາຍ → ສະຕັອກ → ບັນຊີ) ຕ້ອງຢູ່ຝັ່ງດຽວກັນ. ເມື່ອຍ້າຍ sales ຕ້ອງຍ້າຍ warehouse.moveStock ໄປ domain ພ້ອມກັນ.
- ການເພີ່ມຊ່ອງຂໍ້ມູນ ຕ້ອງແກ້ schema (domain) + service (api), ສ່ວນ BFF ສ່ວນໃຫຍ່ບໍ່ຕ້ອງແກ້.

## ການຍ້າຍແອັບຕໍ່ໄປ (ແບບດຽວກັນ)

1. ຍ້າຍ read model + Zod schema ໄປ `packages/domain/src/<app>/`.
2. ສ້າງ `api/src/<app>/` (module, controller ທີ່ມີ `@RequireApp`, service ທີ່ຍ້າຍ logic ມາ 1:1).
3. ປ່ຽນ `src/modules/<app>/actions` ແລະ `queries` ເປັນໂຕເອີ້ນ api.
   ໄຟລ໌ `"use server"` ຫ້າມ `export type { X }` (ທີ່ບໍ່ມີ `from`) ເພາະ Next ຈະພັງຕອນແລ່ນ. ໃຫ້ component import type ຈາກ `@one/domain` ໂດຍກົງ.
4. ເພີ່ມ `api/test/<app>.e2e.mts` (ໃຊ້ `test/helpers.mts`) ແລະແລ່ນ `scripts/e2e.ts` ທັງໝົດ.
   - test ຫ້າມລຶບທັງຕາຕະລາງ. ຖ້າຕ້ອງແກ້ຂໍ້ມູນທີ່ມີຢູ່ແລ້ວ (ເຊັ່ນ ການຕັ້ງຄ່າ), ໃຫ້ເກັບຄ່າເດີມໄວ້ກ່ອນ ແລ້ວຄືນທີລະ key ໃນ transaction.
   - ຖານ `one_dev` ອາດມີຜູ້ໃຊ້ທົດລອງໃນ browser ພ້ອມກັນ. ການລ້າງຂໍ້ມູນ test ຕ້ອງຫາຈາກ**ເຄື່ອງໝາຍຂອງ test** (id, SKU, ຊື່ E2E…) ບໍ່ແມ່ນຈາກຊ່ວງເວລາ. ຖ້າລຶບ "ທຸກຢ່າງທີ່ສ້າງຫຼັງເວລາ X" ຈະລຶບຂໍ້ມູນຂອງຄົນອື່ນ.
   - `after()` ຕ້ອງປິດ connection ໃນ `finally`. ຖ້າບໍ່ດັ່ງນັ້ນ ເມື່ອການລ້າງຂໍ້ມູນລົ້ມ test ຈະຄ້າງ ແລະບໍ່ສະແດງ error.
