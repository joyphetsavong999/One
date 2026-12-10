// E2E ຂອງ api ແອັບຂາຍໜ້າຮ້ານ + ການຂາຍ: ສິດ, ກະເງິນ (ເປີດ / ປິດ / ຂາດເກີນ), ຂາຍ POS (ຕ້ອງມີກະ),
// ຮັບຊຳລະໜີ້, ຈັດສົ່ງ, ຮັບຄືນ, ຍົກເລີກບິນ, ເອກະສານພິມ
// ໃຊ້ຜູ້ໃຊ້ test ທັງໝົດ — ບໍ່ແຕະກະເງິນຂອງເຈົ້າຂອງຮ້ານ
import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { cookieFor, newDb, startApi, type Api } from "./helpers.mts";

const TAG = `E2ERT${Date.now()}`;
const db = newDb();
let api: Api;
const cashierId = `e2e_${randomUUID()}`; // ຂາຍໜ້າຮ້ານ EDIT
const mgrId = `e2e_${randomUUID()}`; // ຂາຍໜ້າຮ້ານ MANAGE
const wsId = `e2e_${randomUUID()}`; // ຂາຍສົ່ງ EDIT (ຮັບຊຳລະໜີ້ໄດ້)
const outsiderId = `e2e_${randomUUID()}`;
let cashier = "";
let mgr = "";
let ws = "";
let outsider = "";
const customerId = `e2e_${randomUUID()}`;
const debtorId = `e2e_${randomUUID()}`; // ລູກໜີ້ໜ້າຮ້ານ (ທົດສອບຮັບຊຳລະ)
const wsCustomerId = `e2e_${randomUUID()}`; // ລູກຄ້າລາຄາສົ່ງ → ບິນ WHOLESALE
const categoryId = `e2e_${randomUUID()}`;
const productId = `e2e_${randomUUID()}`;
let baseUnitId = "";
let shiftId = "";
let saleId = "";
let saleCode = "";
let cancelRefund = 0; // ເງິນທີ່ຄືນຕອນຍົກເລີກບິນ (ຜູ້ຈັດການ, ໂອນ) — ລາຍງານປະຈຳວັນນັບນຳ

const num = async (sql: string, p: unknown[]) => Number((await db.query(sql, p)).rows[0].v);
const stock = () => num(`SELECT "stockQty"::float AS v FROM products WHERE id = $1`, [productId]);
const saleRow = async () => (await db.query(`SELECT * FROM sales WHERE id = $1`, [saleId])).rows[0];
/** ທຸກລາຍການບັນຊີຂອງບິນນີ້ລວມກັນຕ້ອງສົມດຸນ */
async function saleJournalBalanced() {
  const r = await db.query(
    `SELECT COUNT(DISTINCT e.id)::int AS n, SUM(l.debit)::float AS dr, SUM(l.credit)::float AS cr FROM journal_lines l JOIN journal_entries e ON e.id = l."entryId" WHERE e."refType" = 'sale' AND e."refId" = $1`,
    [saleId]
  );
  assert.equal(r.rows[0].dr, r.rows[0].cr);
  return r.rows[0].n as number;
}

before(async () => {
  await db.connect();
  const users: [string, string, string | null, string | null][] = [
    [cashierId, "E2E cashier", "retail", "EDIT"],
    [mgrId, "E2E manager", "retail", "MANAGE"],
    [wsId, "E2E wholesale", "wholesale", "EDIT"],
    [outsiderId, "E2E outsider", null, null],
  ];
  for (const [id, name, app, level] of users) {
    await db.query(
      `INSERT INTO users (id, username, "passwordHash", name, role, "isActive", "tokenVersion", "updatedAt") VALUES ($1, $1, 'x', $2, 'STAFF', true, 0, now())`,
      [id, name]
    );
    if (app) await db.query(`INSERT INTO user_app_access (id, "userId", app, level) VALUES ($1, $2, $3, $4)`, [`e2e_${randomUUID()}`, id, app, level]);
  }
  [cashier, mgr, ws, outsider] = await Promise.all([cookieFor(cashierId), cookieFor(mgrId), cookieFor(wsId), cookieFor(outsiderId)]);
  baseUnitId = (await db.query(`SELECT id FROM units LIMIT 1`)).rows[0].id;
  await db.query(`INSERT INTO categories (id, name) VALUES ($1, $2)`, [categoryId, TAG]);
  await db.query(
    `INSERT INTO products (id, sku, name, "categoryId", "baseUnitId", "costPrice", "sellPrice", "stockQty", "minStock", "updatedAt") VALUES ($1, $2, $2, $3, $4, 1000, 2000, 10, 0, now())`,
    [productId, TAG, categoryId, baseUnitId]
  );
  await db.query(`INSERT INTO customers (id, name, "creditLimit", "isActive", "priceTier") VALUES ($1, $2, 100000, true, 'RETAIL')`, [customerId, TAG]);
  await db.query(`INSERT INTO customers (id, name, phone, "creditLimit", "isActive", "priceTier") VALUES ($1, $2, '020555', 100000, true, 'RETAIL')`, [debtorId, `${TAG}-debtor`]);
  await db.query(`INSERT INTO customers (id, name, "creditLimit", "isActive", "priceTier") VALUES ($1, $2, 100000, true, 'WHOLESALE_CASH')`, [wsCustomerId, `${TAG}-ws`]);
  api = await startApi(4108);
});

after(async () => {
  api?.stop();
  try {
    const testUsers = [cashierId, mgrId, wsId, outsiderId];
    const sales = (await db.query(`SELECT id FROM sales WHERE "customerId" = ANY($1)`, [[customerId, debtorId, wsCustomerId]])).rows.map((r) => r.id);
    const shifts = (await db.query(`SELECT id, code FROM cash_shifts WHERE "userId" = ANY($1)`, [testUsers])).rows;
    const jv = (
      await db.query(`SELECT id FROM journal_entries WHERE ("refType" = 'sale' AND "refId" = ANY($1)) OR ("refType" = 'shift' AND "refId" = ANY($2))`, [sales, shifts.map((s) => s.id)])
    ).rows.map((r) => r.id);
    await db.query(`DELETE FROM journal_lines WHERE "entryId" = ANY($1)`, [jv]);
    await db.query(`DELETE FROM journal_entries WHERE id = ANY($1)`, [jv]);
    await db.query(`DELETE FROM notifications WHERE type = 'shift.diff' AND title = ANY($1)`, [shifts.map((s) => s.code)]);
    const rts = (await db.query(`SELECT code FROM sale_returns WHERE "saleId" = ANY($1)`, [sales])).rows.map((r) => r.code);
    await db.query(`DELETE FROM notifications WHERE type = 'return.scrap' AND title = ANY($1)`, [rts]);
    await db.query(`DELETE FROM printed_docs WHERE "saleId" = ANY($1)`, [sales]);
    await db.query(`DELETE FROM payments WHERE "saleId" = ANY($1)`, [sales]);
    await db.query(`DELETE FROM stock_movements WHERE "productId" = $1`, [productId]);
    await db.query(`DELETE FROM sale_items WHERE "saleId" = ANY($1)`, [sales]);
    await db.query(`DELETE FROM sales WHERE id = ANY($1)`, [sales]);
    await db.query(`DELETE FROM cash_shifts WHERE id = ANY($1)`, [shifts.map((s) => s.id)]);
    await db.query(`DELETE FROM audit_logs WHERE "refId" = ANY($1) OR "userId" = ANY($2)`, [[...sales, ...shifts.map((s) => s.id)], testUsers]);
    await db.query(`DELETE FROM products WHERE id = $1`, [productId]);
    await db.query(`DELETE FROM categories WHERE id = $1`, [categoryId]);
    await db.query(`DELETE FROM audit_logs WHERE "refType" = 'customer' AND "refId" = ANY($1)`, [[customerId, debtorId, wsCustomerId]]);
    await db.query(`DELETE FROM customers WHERE id = ANY($1)`, [[customerId, debtorId, wsCustomerId]]);
    await db.query(`DELETE FROM held_bills WHERE "userId" = ANY($1)`, [testUsers]);
    await db.query(`DELETE FROM users WHERE id = ANY($1)`, [testUsers]);
  } finally {
    await db.end();
  }
});

describe("ສິດ", () => {
  it("ບໍ່ login → 401, ບໍ່ມີສິດ → 403", async () => {
    assert.equal((await api.call("GET", "/retail/pos")).status, 401);
    for (const p of ["/retail/pos", "/retail/sales", "/retail/shifts", "/retail/documents"]) {
      assert.equal((await api.call("GET", p, { cookie: outsider })).status, 403, p);
    }
    assert.equal((await api.call("POST", "/retail/sales", { cookie: outsider, json: {} })).status, 403);
    assert.equal((await api.call("POST", "/sales/x/payments", { cookie: outsider, json: {} })).status, 403);
  });

  it("ສິດ EDIT ຮັບຄືນ / ຍົກເລີກບິນບໍ່ໄດ້ (MANAGE); ຂາຍສົ່ງ EDIT ເຂົ້າ POS ບໍ່ໄດ້", async () => {
    assert.equal((await api.call("POST", "/sales/x/return", { cookie: cashier, json: {} })).status, 403);
    assert.equal((await api.call("POST", "/sales/x/cancel", { cookie: cashier })).status, 403);
    assert.equal((await api.call("GET", "/retail/pos", { cookie: ws })).status, 403);
  });
});

describe("ກະເງິນ + ຂາຍ POS", () => {
  const item = () => ({ productId, unitId: baseUnitId, qty: 3, unitPrice: 2000 });

  it("ບໍ່ມີກະເປີດ → ຂາຍບໍ່ໄດ້", async () => {
    assert.deepEqual(await api.json("GET", "/retail/shifts/mine", { cookie: cashier }), { shift: null });
    assert.deepEqual(await api.json("POST", "/retail/sales", { cookie: cashier, json: { items: [item()], payments: [] } }), {
      ok: false,
      error: "ກະລຸນາເປີດກະກ່ອນຂາຍ",
    });
  });

  it("ເປີດກະ 50,000; ເປີດຊ້ຳບໍ່ໄດ້", async () => {
    assert.deepEqual(await api.json("POST", "/retail/shifts", { cookie: cashier, json: { openingCash: -1 } }), { ok: false, error: "ຈຳນວນເງິນບໍ່ຖືກຕ້ອງ" });
    assert.deepEqual(await api.json("POST", "/retail/shifts", { cookie: cashier, json: { openingCash: 50000 } }), { ok: true });
    assert.deepEqual(await api.json("POST", "/retail/shifts", { cookie: cashier, json: { openingCash: 1 } }), { ok: false, error: "ທ່ານມີກະທີ່ເປີດຢູ່ແລ້ວ" });
    const mine = await api.json<{ shift: { id: string; openingCash: string } }>("GET", "/retail/shifts/mine", { cookie: cashier });
    shiftId = mine.shift.id;
    assert.equal(Number(mine.shift.openingCash), 50000);
  });

  it("ໜ້າ POS ສະແດງສິນຄ້າ + ເຣດ", async () => {
    const pos = await api.json<{ products: { id: string; stockQty: string }[]; rates: { THB: number; USD: number }; initialQuote: unknown }>("GET", "/retail/pos", { cookie: cashier });
    assert.equal(Number(pos.products.find((p) => p.id === productId)?.stockQty), 10);
    assert.equal(typeof pos.rates.THB, "number");
    assert.equal(pos.initialQuote, null);
  });

  it("ຂາຍ 3 × 2,000 ຈ່າຍສົດ 2,000 → ຕິດໜີ້ 4,000, ສະຕັອກ 7, ຜູກກະ, ບັນຊີສົມດຸນ", async () => {
    const r = await api.json<{ ok: boolean; code?: string; changeLak?: number }>("POST", "/retail/sales", {
      cookie: cashier,
      json: { customerId, items: [item()], payments: [{ method: "CASH", currency: "LAK", amountReceived: 2000 }] },
    });
    assert.equal(r.ok, true);
    saleCode = r.code!;
    saleId = (await db.query(`SELECT id FROM sales WHERE code = $1`, [saleCode])).rows[0].id;
    const s = await saleRow();
    assert.equal(s.shiftId, shiftId);
    assert.equal(s.channel, "RETAIL");
    assert.equal(s.paymentStatus, "PARTIAL");
    assert.deepEqual([Number(s.total), Number(s.paidAmount)], [6000, 2000]);
    assert.equal(await stock(), 7);
    assert.equal(await saleJournalBalanced(), 1);
    const hist = await api.json<{ id: string; items: Record<string, unknown>[] }[]>("GET", "/retail/sales", { cookie: cashier });
    const h = hist.find((x) => x.id === saleId)!;
    assert.equal("costBase" in h.items[0], false);
  });

  it("ຮັບຊຳລະໜີ້ (ສິດຂາຍສົ່ງ) 5,000 → ທອນ 1,000, PAID; ຈ່າຍຊ້ຳບໍ່ໄດ້", async () => {
    assert.deepEqual(await api.json("POST", `/sales/${saleId}/payments`, { cookie: ws, json: { method: "CASH", amountReceived: 5000 } }), { ok: true, changeLak: 1000 });
    assert.equal((await saleRow()).paymentStatus, "PAID");
    assert.deepEqual(await api.json("POST", `/sales/${saleId}/payments`, { cookie: ws, json: { method: "CASH", amountReceived: 1 } }), { ok: false, error: "ບິນນີ້ຈ່າຍຄົບແລ້ວ" });
    await saleJournalBalanced();
  });

  it("ແກ້ຂໍ້ມູນຈັດສົ່ງ → ລໍຖ້າສົ່ງ; ສົ່ງແລ້ວ; ສົ່ງຊ້ຳບໍ່ໄດ້", async () => {
    assert.deepEqual(await api.json("PUT", `/sales/${saleId}/shipping`, { cookie: cashier, json: { shipAddress: "Vientiane" } }), { ok: true });
    assert.equal((await saleRow()).deliveryStatus, "PENDING");
    assert.deepEqual(await api.json("POST", `/sales/${saleId}/delivered`, { cookie: cashier }), { ok: true });
    assert.equal((await saleRow()).deliveryStatus, "DELIVERED");
    assert.deepEqual(await api.json("POST", `/sales/${saleId}/delivered`, { cookie: cashier }), { ok: false, error: "ບິນນີ້ສົ່ງແລ້ວ" });
  });

  it("ຮັບຄືນ 1 (MANAGE) → ຄືນເງິນ 2,000, ສະຕັອກ 8; ຄືນເກີນບໍ່ໄດ້; ຄືນເງິນສົດບໍ່ມີກະບໍ່ໄດ້", async () => {
    const items = (await db.query(`SELECT id FROM sale_items WHERE "saleId" = $1`, [saleId])).rows;
    const ret = (qty: number, extra: Record<string, unknown> = {}) =>
      api.json<{ ok: boolean; code?: string; refundLak?: number; error?: string }>("POST", `/sales/${saleId}/return`, {
        cookie: mgr,
        json: { reason: "CHANGE_MIND", items: [{ saleItemId: items[0].id, qty }], ...extra },
      });
    assert.deepEqual(await ret(5), { ok: false, error: "ຈຳນວນຄືນຫຼາຍກວ່າທີ່ຂາຍ" });
    // ຜູ້ຈັດການຍັງບໍ່ໄດ້ເປີດກະ → ຄືນເງິນສົດບໍ່ໄດ້, ໂອນໄດ້
    assert.deepEqual(await ret(1), { ok: false, error: "ກະລຸນາເປີດກະກ່ອນຄືນເງິນສົດ" });
    const r = await ret(1, { refundMethod: "TRANSFER" });
    assert.deepEqual([r.ok, r.refundLak, /^RT-\d{8}-\d{3}$/.test(r.code ?? "")], [true, 2000, true]);
    assert.equal(await stock(), 8);
    assert.deepEqual([Number((await saleRow()).total), Number((await saleRow()).paidAmount)], [4000, 4000]);
    await saleJournalBalanced();
  });

  it("ຍົກເລີກບິນ (MANAGE) → ສະຕັອກຄືນ 10; ຍົກເລີກ / ຮັບຊຳລະຊ້ຳບໍ່ໄດ້", async () => {
    const paid = Number((await saleRow()).paidAmount);
    const r = await api.json<{ ok: boolean; refundLak?: number; error?: string }>("POST", `/sales/${saleId}/cancel`, {
      cookie: mgr,
      json: { reason: "e2e", refundMethod: "TRANSFER" },
    });
    assert.equal(r.ok, true, r.error);
    assert.equal(r.refundLak, paid);
    cancelRefund = paid;
    assert.equal(await stock(), 10);
    assert.equal((await saleRow()).status, "CANCELLED");
    assert.deepEqual(await api.json("POST", `/sales/${saleId}/cancel`, { cookie: mgr, json: { reason: "e2e" } }), { ok: false, error: "ບິນນີ້ຖືກຍົກເລີກແລ້ວ" });
    assert.deepEqual(await api.json("POST", `/sales/${saleId}/payments`, { cookie: ws, json: { method: "CASH", amountReceived: 1 } }), { ok: false, error: "ບິນນີ້ຖືກຍົກເລີກແລ້ວ" });
    await saleJournalBalanced();
  });

  it("ປິດກະ: ຄົນອື່ນ (EDIT) ປິດບໍ່ໄດ້; ຜູ້ຈັດການເຫັນຍອດ 52,000 ແລະປິດແທນ ນັບໄດ້ 51,000 → ຂາດ 1,000 ລົງບັນຊີ + ແຈ້ງເຕືອນ", async () => {
    assert.deepEqual(await api.json("POST", "/retail/shifts", { cookie: mgr, json: { openingCash: 0 } }), { ok: true });
    const mgrShift = (await api.json<{ shift: { id: string } }>("GET", "/retail/shifts/mine", { cookie: mgr })).shift.id;
    assert.deepEqual(await api.json("POST", `/retail/shifts/${mgrShift}/close`, { cookie: cashier, json: { closingCash: 0 } }), {
      ok: false,
      error: "ປິດໄດ້ສະເພາະກະຂອງຕົນເອງ",
    });
    // ເງິນສົດຂອງພະນັກງານຂາຍ: ຕັ້ງຕົ້ນ 50,000 + ຮັບຕອນຂາຍ 2,000 (ຊຳລະໜີ້ / ຄືນເງິນ ເປັນຂອງຜູ້ໃຊ້ອື່ນ)
    const page = await api.json<{ othersOpen: Record<string, { expectedCash: number }>; history: { id: string }[] }>("GET", "/retail/shifts", { cookie: mgr });
    assert.equal(page.othersOpen[shiftId].expectedCash, 52000);
    assert.ok(page.history.some((h) => h.id === shiftId));
    const own = await api.json<{ othersOpen: Record<string, unknown>; history: { id: string }[] }>("GET", "/retail/shifts", { cookie: cashier });
    assert.equal(own.history.some((h) => h.id === mgrShift), false);

    assert.deepEqual(await api.json("POST", `/retail/shifts/${shiftId}/close`, { cookie: mgr, json: { closingCash: 51000, note: TAG } }), { ok: true, difference: -1000 });
    const jv = await db.query(
      `SELECT SUM(l.debit)::float AS dr, SUM(l.credit)::float AS cr FROM journal_lines l JOIN journal_entries e ON e.id = l."entryId" WHERE e."refType" = 'shift' AND e."refId" = $1`,
      [shiftId]
    );
    assert.equal(jv.rows[0].dr, 1000);
    assert.equal(jv.rows[0].cr, 1000);
    const code = (await db.query(`SELECT code FROM cash_shifts WHERE id = $1`, [shiftId])).rows[0].code;
    assert.ok((await num(`SELECT COUNT(*)::int AS v FROM notifications WHERE type = 'shift.diff' AND title = $1`, [code])) > 0);
    assert.deepEqual(await api.json("POST", `/retail/shifts/${shiftId}/close`, { cookie: mgr, json: { closingCash: 0 } }), { ok: false, error: "ກະນີ້ປິດແລ້ວ ຫຼືບໍ່ພົບ" });
    assert.deepEqual(await api.json("POST", `/retail/shifts/${mgrShift}/close`, { cookie: mgr, json: { closingCash: 0 } }), { ok: true, difference: 0 });
  });
});

describe("ເອກະສານພິມ (login ເທົ່ານັ້ນ)", () => {
  it("ຂໍ້ມູນບິນ / ໃບສະເໜີ ສຳລັບພິມ; ບໍ່ພົບ → 404", async () => {
    const doc = await api.json<{ code: string; items: unknown[] }>("GET", `/sales/${saleId}/document`, { cookie: outsider });
    assert.equal(doc.code, saleCode);
    assert.equal((await api.call("GET", "/sales/nope/document", { cookie: outsider })).status, 404);
    assert.equal((await api.call("GET", "/sales/quotes/nope/document", { cookie: outsider })).status, 404);
    assert.equal((await api.call("GET", `/sales/${saleId}/document`)).status, 401);
  });

  it("ເກັບສຳເນົາ: ເກັບຕົວລ່າສຸດຕໍ່ docType, ອ່ານຄືນໄດ້ HTML ເດີມ; ໃຫຍ່ເກີນ 3MB → TOO_LARGE", async () => {
    for (const html of [`<p>${TAG} v1</p>`, `<p>${TAG} ວ2</p>`]) {
      assert.deepEqual(await api.json("POST", "/sales/printed-docs", { cookie: outsider, json: { kind: "SALE", id: saleId, docType: "invoice", html } }), { ok: true });
    }
    const rows = (await db.query(`SELECT id FROM printed_docs WHERE "saleId" = $1`, [saleId])).rows;
    assert.equal(rows.length, 1);
    const doc = await api.json<{ html: string; docType: string }>("GET", `/sales/printed-docs/${rows[0].id}`, { cookie: outsider });
    assert.deepEqual([doc.docType, doc.html], ["invoice", `<p>${TAG} ວ2</p>`]);
    const list = await api.json<{ id: string; sale: { code: string } }[]>("GET", "/retail/documents?kind=SALE", { cookie: cashier });
    assert.equal(list.find((d) => d.id === rows[0].id)?.sale.code, saleCode);
    const big = "x".repeat(3_000_001);
    assert.deepEqual(await api.json("POST", "/sales/printed-docs", { cookie: outsider, json: { kind: "SALE", id: saleId, docType: "receipt", html: big } }), {
      ok: false,
      error: "TOO_LARGE",
    });
  });
});

describe("ລາຍງານປະຈຳວັນ", () => {
  const d = new Date();
  const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  type Report = {
    totals: Record<string, number>;
    money: { sale: { cashLak: number }; refund: { cashLak: number; totalLak: number } };
    topProducts: { productId: string; qtyBase: number; revenue: number; name: string }[];
    byStaff: { userId: string }[];
    staffOptions: { id: string }[];
    shifts: { id: string; status: string; expectedCash: number }[];
    userId: string | null;
  };
  let newShift = "";

  before(async () => {
    // ກະໃໝ່ + ຂາຍ 2 × 2,000 ຈ່າຍສົດຄົບ
    assert.deepEqual(await api.json("POST", "/retail/shifts", { cookie: cashier, json: { openingCash: 0 } }), { ok: true });
    newShift = (await api.json<{ shift: { id: string } }>("GET", "/retail/shifts/mine", { cookie: cashier })).shift.id;
    const r = await api.json<{ ok: boolean }>("POST", "/retail/sales", {
      cookie: cashier,
      json: { customerId, items: [{ productId, unitId: baseUnitId, qty: 2, unitPrice: 2000 }], payments: [{ method: "CASH", currency: "LAK", amountReceived: 4000 }] },
    });
    assert.equal(r.ok, true);
  });

  it("ສິດ: ບໍ່ມີສິດແອັບ → 403; ວັນທີຜິດ / ອະນາຄົດ → 400", async () => {
    assert.equal((await api.call("GET", `/retail/report?date=${today}`, { cookie: outsider })).status, 403);
    for (const q of ["", "?date=2026-02-30", "?date=09-12-2026", "?date=2999-01-01"]) {
      assert.equal((await api.call("GET", `/retail/report${q}`, { cookie: cashier })).status, 400, q);
    }
  });

  it("ແຄຊເຊຍ: ເຫັນແຕ່ຍອດຂອງຕົນເອງ (ສົ່ງ userId ຄົນອື່ນກໍບໍ່ປ່ຽນ), ບໍ່ມີຕົ້ນທຶນ / ກຳໄລ", async () => {
    const own = await api.json<Report>("GET", `/retail/report?date=${today}`, { cookie: cashier });
    const spoof = await api.json<Report>("GET", `/retail/report?date=${today}&userId=${mgrId}`, { cookie: cashier });
    assert.deepEqual(spoof, own);
    assert.equal(own.userId, cashierId);
    // ບິນທີ່ສຳເລັດ 1 (4,000) + ບິນທີ່ຍົກເລີກ 1; ເງິນສົດທີ່ແຄຊເຊຍຮັບ = 2,000 (ບິນທຳອິດ) + 4,000
    assert.equal(own.totals.bills, 1);
    assert.equal(own.totals.total, 4000);
    assert.equal(own.totals.cancelledBills, 1);
    assert.equal(own.money.sale.cashLak, 6000);
    assert.equal(own.money.refund.cashLak, 0); // ຄືນເງິນເປັນຂອງຜູ້ຈັດການ
    assert.equal("cost" in own.totals || "profit" in own.totals, false);
    assert.deepEqual([own.byStaff, own.staffOptions], [[], []]);
    const p = own.topProducts.find((x) => x.productId === productId)!;
    assert.deepEqual([p.qtyBase, p.revenue, p.name], [2, 4000, TAG]);
    assert.equal(own.shifts.find((s) => s.id === newShift)?.expectedCash, 4000);
    assert.equal(own.shifts.find((s) => s.id === shiftId)?.status, "CLOSED");
  });

  it("ຜູ້ຈັດການ: ກັ່ນຕອງຕາມພະນັກງານໄດ້ ແລະມີລາຍຊື່ໃຫ້ເລືອກ", async () => {
    const r = await api.json<Report>("GET", `/retail/report?date=${today}&userId=${cashierId}`, { cookie: mgr });
    assert.equal(r.userId, cashierId);
    assert.equal(r.totals.bills, 1);
    assert.deepEqual(r.byStaff.map((s) => s.userId), [cashierId]);
    assert.ok(r.staffOptions.some((s) => s.id === cashierId));
    const mine = await api.json<Report>("GET", `/retail/report?date=${today}&userId=${mgrId}`, { cookie: mgr });
    assert.equal(mine.money.refund.totalLak, -2000 - cancelRefund); // ຄືນເງິນໂອນ: ຮັບຄືນ + ຍົກເລີກບິນ
  });
});

describe("ພັກບິນ / ເອີ້ນຄືນ", () => {
  // ຕົວເລກເປັນ string ຄືກັບ state ຂອງ POS — ເອີ້ນຄືນຕ້ອງໄດ້ຄ່າເດີມທຸກຕົວອັກສອນ
  const payload = () => ({
    lines: [{ productId, unitId: baseUnitId, qty: "2", unitPrice: "2000", extraQty: "1", weightActual: "" }],
    customerId,
    customerName: "",
    discount: "500",
    shipAddress: TAG,
    shipPhone: "",
    transport: "",
    vehicleNo: "",
    deliveryDate: "",
    quoteId: null,
  });
  const hold = (cookie: string, over: Record<string, unknown> = {}) =>
    api.json<{ ok: boolean; id?: string; error?: string }>("POST", "/retail/held", {
      cookie,
      json: { label: TAG, customerName: TAG, total: 5500, payload: payload(), ...over },
    });
  type Held = { id: string; label: string; customerName: string; itemCount: number; total: string; userId: string; user: { name: string } };
  let a = "";
  let b = "";

  it("ສິດ: ບໍ່ມີສິດແອັບ → 403; ຂາຍສົ່ງ EDIT ພັກບໍ່ໄດ້", async () => {
    assert.equal((await api.call("GET", "/retail/held", { cookie: outsider })).status, 403);
    assert.equal((await api.call("POST", "/retail/held", { cookie: ws, json: {} })).status, 403);
    assert.equal((await api.call("POST", "/retail/held/x/resume", { cookie: outsider })).status, 403);
  });

  it("ບໍ່ມີກະເປີດ → ພັກບໍ່ໄດ້; ຂໍ້ມູນຜິດ → ປະຕິເສດ", async () => {
    assert.deepEqual(await hold(mgr), { ok: false, error: "ກະລຸນາເປີດກະກ່ອນ" });
    for (const bad of [
      { payload: { ...payload(), lines: [] } },
      { payload: { ...payload(), lines: [{ productId, unitId: baseUnitId, qty: "0", unitPrice: "1" }] } },
      { payload: { ...payload(), lines: [{ productId, unitId: baseUnitId, qty: "abc", unitPrice: "1" }] } },
      { total: -1 },
      { label: "x".repeat(61) },
    ]) {
      assert.deepEqual(await hold(cashier, bad), { ok: false, error: "ຂໍ້ມູນບິນບໍ່ຖືກຕ້ອງ" }, JSON.stringify(bad).slice(0, 80));
    }
  });

  it("ພັກ → ເຫັນໃນລາຍການ (ທຸກຄົນ), ນັບໃນ POS + ໜ້າກະ, ສະຕັອກບໍ່ປ່ຽນ", async () => {
    const before = await stock();
    const r = await hold(cashier);
    assert.equal(r.ok, true);
    a = r.id!;
    assert.deepEqual(await api.json("POST", "/retail/shifts", { cookie: mgr, json: { openingCash: 0 } }), { ok: true });
    b = (await hold(mgr, { label: `${TAG}-b` })).id!;
    assert.equal(await stock(), before);

    const list = await api.json<Held[]>("GET", "/retail/held", { cookie: mgr });
    const row = list.find((h) => h.id === a)!;
    assert.deepEqual([row.label, row.customerName, row.itemCount, Number(row.total), row.userId, row.user.name], [TAG, TAG, 1, 5500, cashierId, "E2E cashier"]);
    assert.equal("payload" in row, false);
    assert.ok(list.some((h) => h.id === b));
    assert.ok((await api.json<{ heldCount: number }>("GET", "/retail/pos", { cookie: cashier })).heldCount >= 2);
    assert.equal((await api.json<{ myHeldCount: number }>("GET", "/retail/shifts", { cookie: cashier })).myHeldCount, 1);
  });

  it("ລຶບ: ແຄຊເຊຍລຶບບິນຂອງຄົນອື່ນບໍ່ໄດ້", async () => {
    assert.deepEqual(await api.json("POST", `/retail/held/${b}/discard`, { cookie: cashier }), { ok: false, error: "ລຶບໄດ້ສະເພາະບິນທີ່ຕົນເອງພັກ" });
  });

  it("ເອີ້ນຄືນ (ຄົນອື່ນກໍໄດ້) → payload ຄືເດີມ, ບິນຫາຍ; ເອີ້ນຊ້ຳບໍ່ໄດ້", async () => {
    const r = await api.json<{ ok: boolean; payload: unknown }>("POST", `/retail/held/${a}/resume`, { cookie: mgr });
    assert.deepEqual(r, { ok: true, payload: payload() });
    assert.equal(await num(`SELECT COUNT(*)::int AS v FROM held_bills WHERE id = $1`, [a]), 0);
    assert.deepEqual(await api.json("POST", `/retail/held/${a}/resume`, { cookie: cashier }), { ok: false, error: "ບິນນີ້ຖືກເອີ້ນຄືນ ຫຼືລຶບແລ້ວ" });
  });

  it("2 ເຄື່ອງເອີ້ນບິນດຽວກັນພ້ອມກັນ → ໄດ້ເຄື່ອງດຽວ", async () => {
    const c = (await hold(cashier)).id!;
    const rs = await Promise.all([
      api.json<{ ok: boolean }>("POST", `/retail/held/${c}/resume`, { cookie: cashier }),
      api.json<{ ok: boolean }>("POST", `/retail/held/${c}/resume`, { cookie: mgr }),
    ]);
    assert.equal(rs.filter((x) => x.ok).length, 1);
  });

  it("ຜູ້ຈັດການລຶບໄດ້; ລຶບຊ້ຳບໍ່ໄດ້; audit ຄົບທຸກການກະທຳ", async () => {
    assert.deepEqual(await api.json("POST", `/retail/held/${b}/discard`, { cookie: mgr }), { ok: true });
    assert.deepEqual(await api.json("POST", `/retail/held/${b}/discard`, { cookie: mgr }), { ok: false, error: "ບິນນີ້ຖືກເອີ້ນຄືນ ຫຼືລຶບແລ້ວ" });
    const rows = (await db.query(`SELECT action, "refId" FROM audit_logs WHERE "refType" = 'heldBill' AND "refId" = ANY($1) ORDER BY "createdAt"`, [[a, b]])).rows;
    assert.deepEqual(
      rows.map((x) => `${x.action}:${x.refId === a ? "a" : "b"}`),
      ["held.create:a", "held.create:b", "held.resume:a", "held.discard:b"]
    );
  });
});

describe("ຮັບຄືນສິນຄ້າ (ໃບ RT-)", () => {
  let sid = "";
  let itemId = "";
  let creditSale = "";
  let creditItem = "";
  let mgrShift = "";
  const codes: string[] = [];
  const ret = (id: string, json: Record<string, unknown>) =>
    api.json<{ ok: boolean; code?: string; refundLak?: number; error?: string }>("POST", `/sales/${id}/return`, { cookie: mgr, json });
  const accSum = (code: string, refId: string) =>
    num(
      `SELECT COALESCE(SUM(l.debit - l.credit), 0)::float AS v FROM journal_lines l JOIN journal_entries e ON e.id = l."entryId" JOIN accounts a ON a.id = l."accountId" WHERE e."refType" = 'sale' AND e."refId" = $1 AND a.code = $2`,
      [refId, code]
    );
  const sell = async (paid: number) => {
    const r = await api.json<{ ok: boolean; code: string }>("POST", "/retail/sales", {
      cookie: cashier,
      json: { customerId, items: [{ productId, unitId: baseUnitId, qty: 2, unitPrice: 2000 }], payments: paid ? [{ method: "CASH", currency: "LAK", amountReceived: paid }] : [] },
    });
    assert.equal(r.ok, true);
    const id = (await db.query(`SELECT id FROM sales WHERE code = $1`, [r.code])).rows[0].id as string;
    return { id, item: (await db.query(`SELECT id FROM sale_items WHERE "saleId" = $1`, [id])).rows[0].id as string };
  };

  before(async () => {
    ({ id: sid, item: itemId } = await sell(4000));
    ({ id: creditSale, item: creditItem } = await sell(0));
    mgrShift = (await api.json<{ shift: { id: string } }>("GET", "/retail/shifts/mine", { cookie: mgr })).shift.id;
  });

  it("ກວດຂໍ້ມູນ: ບໍ່ມີເຫດຜົນ / ອື່ນໆບໍ່ມີໝາຍເຫດ / ລາຍການຊ້ຳ → ປະຕິເສດ", async () => {
    assert.deepEqual(await ret(sid, { items: [{ saleItemId: itemId, qty: 1 }] }), { ok: false, error: "ຂໍ້ມູນບໍ່ຄົບຖ້ວນ" });
    assert.deepEqual(await ret(sid, { reason: "OTHER", items: [{ saleItemId: itemId, qty: 1 }] }), { ok: false, error: "ກະລຸນາໃສ່ໝາຍເຫດ (ເຫດຜົນອື່ນໆ)" });
    assert.deepEqual(
      await ret(sid, { reason: "WRONG_ITEM", items: [{ saleItemId: itemId, qty: 1 }, { saleItemId: itemId, qty: 1 }] }),
      { ok: false, error: "ຂໍ້ມູນບໍ່ຄົບຖ້ວນ" }
    );
  });

  it("ຂອງດີ: ກັບເຂົ້າສະຕັອກ, ຄືນເງິນສົດ (ຜູກກະ), ບັນຊີ 1301", async () => {
    const before = await stock();
    const r = await ret(sid, { reason: "WRONG_ITEM", items: [{ saleItemId: itemId, qty: 1 }] });
    assert.deepEqual([r.ok, r.refundLak], [true, 2000]);
    codes.push(r.code!);
    assert.equal(await stock(), before + 1);
    const row = (await db.query(`SELECT * FROM sale_returns WHERE code = $1`, [r.code])).rows[0];
    assert.deepEqual([row.shiftId, row.refundMethod, row.reason, Number(row.refundLak)], [mgrShift, "CASH", "WRONG_ITEM", 2000]);
    const pay = (await db.query(`SELECT amount::float AS a, method FROM payments WHERE "saleId" = $1 AND note = $2`, [sid, `ຄືນເງິນ ${r.code}`])).rows[0];
    assert.deepEqual([pay.a, pay.method], [-2000, "CASH"]);
    assert.equal(await accSum("1301", sid), -2000 + 1000); // ຂາຍອອກ 2 × 1,000 ແລ້ວກັບເຂົ້າ 1
  });

  it("ຂອງເສຍ: ບໍ່ກັບສະຕັອກ, ຕົ້ນທຶນລົງ 5201, ແຈ້ງເຕືອນຜູ້ຈັດການ", async () => {
    const before = await stock();
    const r = await ret(sid, { reason: "DEFECT", note: TAG, items: [{ saleItemId: itemId, qty: 1, restock: false }] });
    assert.equal(r.ok, true);
    codes.push(r.code!);
    assert.equal(await stock(), before);
    assert.equal(await accSum("5201", sid), 1000);
    assert.equal(await accSum("5101", sid), 0); // ຕົ້ນທຶນຂາຍກັບຄືນໝົດ
    assert.ok((await num(`SELECT COUNT(*)::int AS v FROM notifications WHERE type = 'return.scrap' AND title = $1`, [r.code])) > 0);
    const s = (await db.query(`SELECT total::float AS t, "paidAmount"::float AS p FROM sales WHERE id = $1`, [sid])).rows[0];
    assert.deepEqual([s.t, s.p], [0, 0]);
    assert.deepEqual(await ret(sid, { reason: "DEFECT", items: [{ saleItemId: itemId, qty: 1 }] }), { ok: false, error: "ຈຳນວນຄືນຫຼາຍກວ່າທີ່ຂາຍ" });
  });

  it("ບິນຕິດໜີ້: ຫຼຸດໜີ້ ບໍ່ມີເງິນຄືນ ບໍ່ຕ້ອງມີກະ; ຄືນພ້ອມກັນ 2 ຄັ້ງ → ສຳເລັດຄັ້ງດຽວ", async () => {
    const r = await ret(creditSale, { reason: "CHANGE_MIND", items: [{ saleItemId: creditItem, qty: 1 }] });
    assert.deepEqual([r.ok, r.refundLak], [true, 0]);
    codes.push(r.code!);
    const row = (await db.query(`SELECT "refundMethod", "shiftId" FROM sale_returns WHERE code = $1`, [r.code])).rows[0];
    assert.deepEqual([row.refundMethod, row.shiftId], [null, null]);
    assert.equal(await num(`SELECT COUNT(*)::int AS v FROM payments WHERE "saleId" = $1`, [creditSale]), 0);
    assert.equal(await accSum("1201", creditSale), 2000);
    const both = await Promise.all([1, 2].map(() => ret(creditSale, { reason: "CHANGE_MIND", items: [{ saleItemId: creditItem, qty: 1 }] })));
    assert.equal(both.filter((x) => x.ok).length, 1);
    codes.push(both.find((x) => x.ok)!.code!);
  });

  it("ຊອກບິນຈາກລະຫັດ (ໂຕນ້ອຍກໍໄດ້) → ຈຳນວນທີ່ຄືນແລ້ວ, ບໍ່ມີຕົ້ນທຶນ; ບໍ່ພົບ → 404", async () => {
    const code = (await db.query(`SELECT code FROM sales WHERE id = $1`, [sid])).rows[0].code as string;
    const s = await api.json<{ id: string; customerName: string; items: Record<string, unknown>[] }>("GET", `/retail/returns/lookup?code=${code.toLowerCase()}`, { cookie: cashier });
    assert.deepEqual([s.id, s.customerName, Number(s.items[0].returnedQty)], [sid, TAG, 2]);
    assert.equal("costBase" in s.items[0], false);
    assert.equal((await api.call("GET", "/retail/returns/lookup?code=nope", { cookie: cashier })).status, 404);
    assert.equal((await api.call("GET", "/retail/returns/lookup?code=x", { cookie: outsider })).status, 403);
  });

  it("ລາຍການໃບຄືນ + ລາຍງານປະຈຳວັນ; ຊ່ວງວັນທີຜິດ → 400", async () => {
    const list = await api.json<{ code: string; items: { restock: boolean }[] }[]>("GET", "/retail/returns", { cookie: cashier });
    for (const c of codes) assert.ok(list.some((x) => x.code === c), c);
    assert.equal(list.find((x) => x.code === codes[1])!.items[0].restock, false);
    for (const q of ["?from=2026-02-30", "?from=2026-12-09&to=2026-01-01", "?from=2020-01-01&to=2026-12-09"]) {
      assert.equal((await api.call("GET", `/retail/returns${q}`, { cookie: cashier })).status, 400, q);
    }
    const d = new Date();
    const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    const rep = await api.json<{ returns: { count: number; refund: number; scrapAmount: number } }>("GET", `/retail/report?date=${today}&userId=${mgrId}`, { cookie: mgr });
    // ຜູ້ຈັດການຮັບຄືນ: 1 (ໂອນ 2,000) + ໃບໃນ describe ນີ້ 4 ໃບ (ຄືນສົດ 2,000 + 2,000, ຕິດໜີ້ 0 + 0)
    assert.deepEqual(rep.returns, { count: 5, amount: 10000, refund: 6000, scrapAmount: 2000 });
  });
});

describe("ລູກໜີ້ໜ້າຮ້ານ + ຮັບຊຳລະລວມ", () => {
  type Collect = { ok: boolean; error?: string; changeLak?: number; allocations?: { saleId: string; code: string; amount: number; status: string }[] };
  const collect = (json: Record<string, unknown>, cookie = cashier) =>
    api.json<Collect>("POST", `/retail/debtors/${debtorId}/payments`, { cookie, json });
  const sellCredit = async (customer: string, qty: number, paid: number) => {
    const r = await api.json<{ ok: boolean; code: string; error?: string }>("POST", "/retail/sales", {
      cookie: cashier,
      json: { customerId: customer, items: [{ productId, unitId: baseUnitId, qty, unitPrice: 2000 }], payments: paid ? [{ method: "CASH", currency: "LAK", amountReceived: paid }] : [] },
    });
    assert.equal(r.ok, true, r.error);
    return (await db.query(`SELECT id FROM sales WHERE code = $1`, [r.code])).rows[0].id as string;
  };
  const ar = (saleId: string) =>
    num(
      `SELECT COALESCE(SUM(l.debit - l.credit), 0)::float AS v FROM journal_lines l JOIN journal_entries e ON e.id = l."entryId" JOIN accounts a ON a.id = l."accountId" WHERE e."refType" = 'sale' AND e."refId" = $1 AND a.code = '1201'`,
      [saleId]
    );
  const cashIn = async () => (await api.json<{ openSummary: { cashInLak: number } }>("GET", "/retail/shifts", { cookie: cashier })).openSummary.cashInLak;
  let bill1 = "";
  let bill2 = "";

  before(async () => {
    await db.query(`UPDATE products SET "stockQty" = "stockQty" + 100 WHERE id = $1`, [productId]);
    bill1 = await sellCredit(debtorId, 3, 0); // 6,000 ຄ້າງທັງໝົດ
    bill2 = await sellCredit(debtorId, 2, 1000); // 4,000 ຈ່າຍ 1,000 → ຄ້າງ 3,000
    await sellCredit(wsCustomerId, 1, 0); // ບິນ WHOLESALE — ບໍ່ຂຶ້ນໃນລູກໜີ້ໜ້າຮ້ານ
  });

  it("ສິດ: ບໍ່ມີສິດແອັບ → 403; ຂາຍສົ່ງ EDIT ຮັບບໍ່ໄດ້", async () => {
    assert.equal((await api.call("GET", "/retail/debtors", { cookie: outsider })).status, 403);
    assert.equal((await api.call("POST", `/retail/debtors/${debtorId}/payments`, { cookie: ws, json: {} })).status, 403);
  });

  it("ລາຍຊື່ + ລາຍລະອຽດ: ສະເພາະບິນໜ້າຮ້ານ, ວົງເງິນທີ່ເຫຼືອ, ບິນເກົ່າສຸດກ່ອນ; ບໍ່ພົບ → 404", async () => {
    const list = await api.json<{ debtors: { customerId: string; billCount: number; outstanding: number; creditLeft: number; aging: { d0_30: number } }[] }>("GET", "/retail/debtors", { cookie: cashier });
    const d = list.debtors.find((x) => x.customerId === debtorId)!;
    assert.deepEqual([d.billCount, d.outstanding, d.creditLeft, d.aging.d0_30], [2, 9000, 91000, 9000]);
    assert.equal(list.debtors.some((x) => x.customerId === wsCustomerId), false);
    const one = await api.json<{ bills: { id: string; outstanding: number }[] }>("GET", `/retail/debtors/${debtorId}`, { cookie: cashier });
    assert.deepEqual(one.bills.map((b) => [b.id, b.outstanding]), [[bill1, 6000], [bill2, 3000]]);
    assert.equal((await api.call("GET", "/retail/debtors/nope", { cookie: cashier })).status, 404);
  });

  it("ກວດຂໍ້ມູນ: ຈຳນວນ 0 / ບິນຂອງລູກຄ້າອື່ນ / ໂອນເກີນຍອດຄ້າງ → ປະຕິເສດ", async () => {
    assert.deepEqual(await collect({ method: "CASH", amountReceived: 0 }), { ok: false, error: "ຂໍ້ມູນບໍ່ຄົບຖ້ວນ" });
    assert.deepEqual(await collect({ method: "CASH", amountReceived: 100, saleIds: [saleId] }), { ok: false, error: "ບິນທີ່ເລືອກບໍ່ແມ່ນໜີ້ຄ້າງຂອງລູກຄ້ານີ້" });
    assert.deepEqual(await collect({ method: "TRANSFER", amountReceived: 9001 }), { ok: false, error: "ເງິນໂອນເກີນຍອດຄ້າງ — ໂອນຕ້ອງບໍ່ເກີນຍອດທີ່ເລືອກ" });
  });

  it("ຈ່າຍລວມ 7,000 ສົດ → ບິນເກົ່າ PAID, ບິນໃໝ່ PARTIAL; ລູກໜີ້ 1201 ຫຼຸດ; ເງິນເຂົ້າກະ", async () => {
    const before = await cashIn();
    const r = await collect({ method: "CASH", amountReceived: 7000, note: TAG });
    assert.deepEqual(r.allocations!.map((a) => [a.saleId, a.amount, a.status]), [[bill1, 6000, "PAID"], [bill2, 1000, "PARTIAL"]]);
    assert.equal(r.changeLak, 0);
    assert.deepEqual([await ar(bill1), await ar(bill2)], [0, 2000]);
    assert.equal(await cashIn(), before + 7000);
  });

  it("ບໍ່ມີກະ: ເງິນສົດບໍ່ໄດ້, ໂອນໄດ້ (ເລືອກບິນ); ເປີດກະໃໝ່ ຈ່າຍເກີນ → ທອນ; ໝົດໜີ້ → ອອກຈາກລາຍຊື່", async () => {
    const mine = (await api.json<{ shift: { id: string } }>("GET", "/retail/shifts/mine", { cookie: cashier })).shift.id;
    assert.equal((await api.json<{ ok: boolean }>("POST", `/retail/shifts/${mine}/close`, { cookie: cashier, json: { closingCash: 0, note: TAG } })).ok, true);
    assert.deepEqual(await collect({ method: "CASH", amountReceived: 100 }), { ok: false, error: "ກະລຸນາເປີດກະກ່ອນຮັບເງິນສົດ" });
    const t = await collect({ method: "TRANSFER", amountReceived: 500, saleIds: [bill2] });
    assert.deepEqual(t.allocations!.map((a) => [a.amount, a.status]), [[500, "PARTIAL"]]);
    assert.deepEqual(await api.json("POST", "/retail/shifts", { cookie: cashier, json: { openingCash: 0 } }), { ok: true });
    const c = await collect({ method: "CASH", amountReceived: 5000 });
    assert.deepEqual([c.allocations!.map((a) => [a.amount, a.status]), c.changeLak], [[[1500, "PAID"]], 3500]);
    const list = await api.json<{ debtors: { customerId: string }[] }>("GET", "/retail/debtors", { cookie: cashier });
    assert.equal(list.debtors.some((x) => x.customerId === debtorId), false);
    assert.deepEqual(await collect({ method: "CASH", amountReceived: 1 }), { ok: false, error: "ລູກຄ້ານີ້ບໍ່ມີໜີ້ຄ້າງ" });
  });

  it("2 ຄົນເກັບໜີ້ບິນດຽວກັນພ້ອມກັນ → ຕັດຄັ້ງດຽວ; audit ຄົບ", async () => {
    const bill3 = await sellCredit(debtorId, 1, 0);
    const rs = await Promise.all([collect({ method: "CASH", amountReceived: 2000 }), collect({ method: "CASH", amountReceived: 2000 }, mgr)]);
    assert.equal(rs.filter((x) => x.ok).length, 1);
    const paid = await num(`SELECT "paidAmount"::float AS v FROM sales WHERE id = $1`, [bill3]);
    assert.equal(paid, 2000);
    assert.equal(await num(`SELECT COUNT(*)::int AS v FROM audit_logs WHERE action = 'debt.collect' AND "refId" = $1`, [debtorId]), 4);
  });
});

describe("ກວດລາຄາ / ຄົ້ນສິນຄ້າ", () => {
  const viewerId = `e2e_${randomUUID()}`; // retail VIEW ຢ່າງດຽວ (ເຊັ່ນ ສາງ) → ບໍ່ເຫັນລາຄາ
  const checkerId = `e2e_${randomUUID()}`; // ບໍ່ມີແອັບ ແຕ່ມີສິດ retail.priceCheck
  let viewer = "";
  let checker = "";
  const pcCat = `e2e_${randomUUID()}`;
  const bundleUnit = `e2e_${randomUUID()}`;
  const pA = `e2e_${randomUUID()}`;
  const pB = `e2e_${randomUUID()}`;
  const pOff = `e2e_${randomUUID()}`;
  const orderId = `e2e_${randomUUID()}`;
  const bc = `${TAG}-BC-Bundle`;

  before(async () => {
    for (const [id, name] of [[viewerId, "E2E viewer"], [checkerId, "E2E price checker"]]) {
      await db.query(
        `INSERT INTO users (id, username, "passwordHash", name, role, "isActive", "tokenVersion", "updatedAt") VALUES ($1, $1, 'x', $2, 'STAFF', true, 0, now())`,
        [id, name]
      );
    }
    await db.query(`INSERT INTO user_app_access (id, "userId", app, level) VALUES ($1, $2, 'retail', 'VIEW')`, [`e2e_${randomUUID()}`, viewerId]);
    await db.query(`INSERT INTO user_permissions (id, "userId", permission, allow) VALUES ($1, $2, 'retail.priceCheck', true)`, [`e2e_${randomUUID()}`, checkerId]);
    [viewer, checker] = await Promise.all([cookieFor(viewerId), cookieFor(checkerId)]);

    await db.query(`INSERT INTO categories (id, name) VALUES ($1, $2)`, [pcCat, `${TAG}-pc`]);
    await db.query(`INSERT INTO units (id, name) VALUES ($1, $2)`, [bundleUnit, `${TAG}-bundle`]);
    const ins = `INSERT INTO products (id, sku, barcode, name, "categoryId", "baseUnitId", "costPrice", "sellPrice", "priceWsCash", "priceProject", "stockQty", "minStock", "isActive", "updatedAt") VALUES ($1, $2, $3, $4, $5, $6, 55555, $7, $8, $9, $10, 20, $11, now())`;
    await db.query(ins, [pA, `${TAG}-PA`, null, `${TAG} ເຫຼັກກ່ອງ 25x25`, pcCat, baseUnitId, 80000, 72000, 70000, 300, true]);
    await db.query(ins, [pB, `${TAG}-PB`, null, `${TAG} ເຫຼັກກ່ອງ 50x50`, pcCat, baseUnitId, 90000, null, null, 0, true]);
    await db.query(ins, [pOff, `${TAG}-OFF`, `${TAG}-BC-OFF`, `${TAG} ເຫຼັກກ່ອງ 25x25 ເກົ່າ`, pcCat, baseUnitId, 80000, null, null, 50, false]);
    await db.query(`INSERT INTO product_units (id, "productId", "unitId", factor, "sellPrice", barcode) VALUES ($1, $2, $3, 100, 7800000, $4)`, [
      `e2e_${randomUUID()}`,
      pA,
      bundleUnit,
      bc,
    ]);
    // ໃບສັ່ງຂາຍທີ່ຍັງບໍ່ອອກບິນ ຈອງ 1 ມັດ (100) ຂອງ pA
    await db.query(
      `INSERT INTO sales_orders (id, code, "customerId", "userId", status, subtotal, total, "updatedAt") VALUES ($1, $2, $3, $4, 'OPEN', 0, 0, now())`,
      [orderId, `${TAG}-SO`, customerId, mgrId]
    );
    await db.query(
      `INSERT INTO sales_order_items (id, "orderId", "productId", "unitId", "unitName", qty, "qtyBase", "unitPrice", total) VALUES ($1, $2, $3, $4, 'bundle', 1, 100, 0, 0)`,
      [`e2e_${randomUUID()}`, orderId, pA, bundleUnit]
    );
  });

  after(async () => {
    await db.query(`DELETE FROM sales_order_items WHERE "orderId" = $1`, [orderId]);
    await db.query(`DELETE FROM sales_orders WHERE id = $1`, [orderId]);
    await db.query(`DELETE FROM product_units WHERE "productId" = ANY($1)`, [[pA, pB, pOff]]);
    await db.query(`DELETE FROM products WHERE id = ANY($1)`, [[pA, pB, pOff]]);
    await db.query(`DELETE FROM units WHERE id = $1`, [bundleUnit]);
    await db.query(`DELETE FROM categories WHERE id = $1`, [pcCat]);
    await db.query(`DELETE FROM user_permissions WHERE "userId" = ANY($1)`, [[viewerId, checkerId]]);
    await db.query(`DELETE FROM user_app_access WHERE "userId" = ANY($1)`, [[viewerId, checkerId]]);
    await db.query(`DELETE FROM users WHERE id = ANY($1)`, [[viewerId, checkerId]]);
  });

  const q = (cookie: string, query: string) => api.call("GET", `/retail/price-check?${query}`, { cookie });

  it("ສິດ: ສິດຂາຍ ຫຼື retail.priceCheck ເທົ່ານັ້ນ (retail VIEW / ຂາຍສົ່ງ / ບໍ່ມີສິດ → 403)", async () => {
    assert.equal((await api.call("GET", "/retail/price-check?q=x")).status, 401);
    for (const c of [viewer, ws, outsider]) {
      assert.equal((await q(c, "q=x")).status, 403);
      assert.equal((await api.call("GET", "/retail/price-check/categories", { cookie: c })).status, 403);
    }
    for (const c of [cashier, checker, mgr]) assert.equal((await q(c, "q=x")).status, 200);
    const cats = await api.call("GET", "/retail/price-check/categories", { cookie: checker });
    assert.equal(cats.status, 200);
    const mine = ((await cats.json()) as { categories: { id: string; count: number }[] }).categories.find((c) => c.id === pcCat);
    assert.equal(mine?.count, 2); // ບໍ່ນັບສິນຄ້າທີ່ປິດ
  });

  it("barcode ຂອງຫົວໜ່ວຍ (ໂຕພິມນ້ອຍ) → ສິນຄ້າທີ່ຖືກ, ໄຮໄລທ໌ຫົວໜ່ວຍ, ລາຄາ 3 ລະດັບ, ບໍ່ມີຕົ້ນທຶນ / ໂຄງການ", async () => {
    const r = await q(checker, `q=${encodeURIComponent(bc.toLowerCase())}`);
    assert.equal(r.status, 200);
    const body = await r.json();
    const raw = JSON.stringify(body);
    assert.ok(!raw.includes("costPrice") && !raw.includes("55555"), "ຕ້ອງບໍ່ສົ່ງຕົ້ນທຶນ");
    assert.ok(!raw.includes("priceProject") && !raw.includes("PROJECT") && !raw.includes("70000"), "ຕ້ອງບໍ່ສົ່ງລາຄາໂຄງການ");
    const res = body as { match: string; items: { id: string; matchedUnitId: string; prices: { unitId: string; prices: Record<string, { price: number; fallback: boolean }> }[]; stock: Record<string, unknown> }[] };
    assert.equal(res.match, "BARCODE");
    assert.equal(res.items.length, 1);
    const it0 = res.items[0];
    assert.equal(it0.id, pA);
    assert.equal(it0.matchedUnitId, bundleUnit);
    const [base, bundle] = it0.prices;
    assert.equal(base.unitId, baseUnitId);
    assert.deepEqual(base.prices.RETAIL, { price: 80000, fallback: false });
    assert.deepEqual(base.prices.WHOLESALE_CASH, { price: 72000, fallback: false });
    assert.deepEqual(base.prices.WHOLESALE_CREDIT, { price: 80000, fallback: true });
    assert.equal(bundle.prices.RETAIL.price, 7800000);
    assert.equal(bundle.prices.WHOLESALE_CASH.price, 7200000);
    // ມີ 300, ຈອງ 100 (ໃບສັ່ງຂາຍ) → ພ້ອມຂາຍ 200 = 2 ມັດ
    assert.equal(it0.stock.onHand, 300);
    assert.equal(it0.stock.reserved, 100);
    assert.equal(it0.stock.sellable, 200);
    assert.deepEqual(it0.stock.big, { unitName: `${TAG}-bundle`, factor: 100, whole: 2, rest: 0 });
  });

  it("SKU ກົງທັງໝົດ → 1 ລາຍການ", async () => {
    const r = (await (await q(cashier, `q=${encodeURIComponent(`${TAG}-pb`.toLowerCase())}`)).json()) as { match: string; items: { id: string; stock: { out: boolean } }[] };
    assert.equal(r.match, "SKU");
    assert.deepEqual(r.items.map((i) => i.id), [pB]);
    assert.equal(r.items[0].stock.out, true);
  });

  it("ຄົ້ນຫຼາຍຄຳ: ທຸກຄຳຕ້ອງພົບ, ບໍ່ມີສິນຄ້າທີ່ປິດ", async () => {
    const all = (await (await q(checker, `q=${encodeURIComponent(`${TAG} ກ່ອງ`)}`)).json()) as { match: string; items: { id: string }[] };
    assert.equal(all.match, "SEARCH");
    assert.deepEqual(all.items.map((i) => i.id).sort(), [pA, pB].sort());
    const one = (await (await q(checker, `q=${encodeURIComponent(`ກ່ອງ ${TAG} 25x25`)}`)).json()) as { items: { id: string }[] };
    assert.deepEqual(one.items.map((i) => i.id), [pA]);
    const off = (await (await q(checker, `q=${encodeURIComponent(`${TAG}-BC-OFF`)}`)).json()) as { match: string; items: unknown[] };
    assert.equal(off.match, "NONE");
    assert.equal(off.items.length, 0);
  });

  it("ໝວດ → ສິນຄ້າເປີດໃຊ້ໃນໝວດ; q ວ່າງ / ຍາວເກີນ → 400", async () => {
    const r = (await (await q(checker, `categoryId=${pcCat}`)).json()) as { match: string; items: { id: string }[] };
    assert.equal(r.match, "CATEGORY");
    assert.deepEqual(r.items.map((i) => i.id).sort(), [pA, pB].sort());
    assert.equal((await q(checker, "q=")).status, 400);
    assert.equal((await q(checker, `q=${"x".repeat(101)}`)).status, 400);
  });
});

describe("ໃບບິນ: ເງິນທອນ + ຍອດທີ່ຮັບແທ້", () => {
  const sell = (payments: Record<string, unknown>[]) =>
    api.json<{ ok: boolean; id?: string; code?: string; changeLak?: number; error?: string }>("POST", "/retail/sales", {
      cookie: cashier,
      json: { customerId, items: [{ productId, unitId: baseUnitId, qty: 1, unitPrice: 2000 }], payments },
    });
  type Doc = { code: string; changeLak: string; payments: { method: string; currency: string; amount: string; amountForeign: string | null; tendered: string | null }[] };

  before(async () => {
    await db.query(`UPDATE products SET "stockQty" = 100 WHERE id = $1`, [productId]);
    const mine = await api.json<{ shift: { id: string } | null }>("GET", "/retail/shifts/mine", { cookie: cashier });
    if (!mine.shift) assert.equal((await api.json<{ ok: boolean }>("POST", "/retail/shifts", { cookie: cashier, json: { openingCash: 0 } })).ok, true);
  });

  it("ຈ່າຍສົດ 5,000 ສຳລັບ 2,000 → ສົ່ງ id ກັບ, ເກັບທອນ 3,000 ແລະຍອດທີ່ຮັບ 5,000", async () => {
    const r = await sell([{ method: "CASH", currency: "LAK", amountReceived: 5000 }]);
    assert.equal(r.ok, true, r.error);
    const row = (await db.query(`SELECT id, "changeLak" FROM sales WHERE code = $1`, [r.code])).rows[0];
    assert.equal(r.id, row.id);
    assert.equal(Number(row.changeLak), 3000);
    const p = (await db.query(`SELECT amount, tendered FROM payments WHERE "saleId" = $1`, [row.id])).rows;
    assert.deepEqual(p.map((x) => [Number(x.amount), Number(x.tendered)]), [[2000, 5000]]);
    const doc = await api.json<Doc>("GET", `/sales/${row.id}/document`, { cookie: cashier });
    assert.equal(Number(doc.changeLak), 3000);
    assert.equal(Number(doc.payments[0].tendered), 5000);
    const jb = await db.query(
      `SELECT SUM(l.debit)::float AS dr, SUM(l.credit)::float AS cr FROM journal_lines l JOIN journal_entries e ON e.id = l."entryId" WHERE e."refType" = 'sale' AND e."refId" = $1`,
      [row.id]
    );
    assert.equal(jb.rows[0].dr, jb.rows[0].cr);
  });

  it("ກີບ + ໂດລາ: ໂດລາເກັບຍອດທີ່ຮັບແທ້ (1 $), ຍອດຕັດບິນຄືເກົ່າ", async (t) => {
    const rates = (await api.json<{ rates: { USD: number } }>("GET", "/retail/pos", { cookie: cashier })).rates;
    if (!(rates.USD > 1000)) return t.skip("ຍັງບໍ່ຕັ້ງເຣດໂດລາ");
    const r = await sell([
      { method: "CASH", currency: "LAK", amountReceived: 1000 },
      { method: "CASH", currency: "USD", amountReceived: 1 },
    ]);
    assert.equal(r.ok, true, r.error);
    assert.equal(r.changeLak, rates.USD - 1000);
    const doc = await api.json<Doc>("GET", `/sales/${r.id}/document`, { cookie: cashier });
    const usd = doc.payments.find((p) => p.currency === "USD")!;
    assert.equal(Number(usd.tendered), 1);
    assert.equal(Number(usd.amount), 1000);
    assert.equal(Number(doc.changeLak), rates.USD - 1000);
  });
});

describe("ສະຕັອກພ້ອມຂາຍ (ແຄຊເຊຍຖືກບລັອກ, ຜູ້ຈັດການອະນຸຍາດໄດ້)", () => {
  const bundleUnit = `e2e_${randomUUID()}`;
  const orders: string[] = [];
  const codes: string[] = [];
  type R = { ok: boolean; id?: string; code?: string; error?: string; shortages?: { sellable: number; need: number }[] };
  const sell = async (cookie: string, items: Record<string, unknown>[], allowOversell?: boolean) => {
    const r = await api.json<R>("POST", "/retail/sales", {
      cookie,
      json: { customerId, items, payments: [{ method: "TRANSFER", currency: "LAK", amountReceived: 1_000_000 }], allowOversell },
    });
    if (r.code) codes.push(r.code);
    return r;
  };
  const base = (qty: number) => ({ productId, unitId: baseUnitId, qty, unitPrice: 2000 });
  const setStock = (n: number) => db.query(`UPDATE products SET "stockQty" = $2 WHERE id = $1`, [productId, n]);
  const ensureShift = async (cookie: string) => {
    const mine = await api.json<{ shift: { id: string } | null }>("GET", "/retail/shifts/mine", { cookie });
    if (!mine.shift) assert.equal((await api.json<{ ok: boolean }>("POST", "/retail/shifts", { cookie, json: { openingCash: 0 } })).ok, true);
  };
  const reserve = async (qty: number) => {
    const id = `e2e_${randomUUID()}`;
    orders.push(id);
    await db.query(
      `INSERT INTO sales_orders (id, code, "customerId", "userId", status, subtotal, total, "updatedAt") VALUES ($1, $2, $3, $4, 'OPEN', $5, $5, now())`,
      [id, `${TAG}-SO${orders.length}`, customerId, wsId, qty * 2000]
    );
    const itemId = `e2e_${randomUUID()}`;
    await db.query(
      `INSERT INTO sales_order_items (id, "orderId", "productId", "unitId", "unitName", qty, "qtyBase", "unitPrice", total) VALUES ($1, $2, $3, $4, 'pc', $5, $5, 2000, $6)`,
      [itemId, id, productId, baseUnitId, qty, qty * 2000]
    );
    return { id, itemId };
  };

  before(async () => {
    await db.query(`INSERT INTO units (id, name) VALUES ($1, $2)`, [bundleUnit, `${TAG}-bundle-sc`]);
    await db.query(`INSERT INTO product_units (id, "productId", "unitId", factor, "sellPrice") VALUES ($1, $2, $3, 10, 19000)`, [`e2e_${randomUUID()}`, productId, bundleUnit]);
    await ensureShift(cashier);
    await ensureShift(mgr);
    await setStock(12);
  });

  after(async () => {
    await db.query(`UPDATE sales SET "salesOrderId" = NULL WHERE "salesOrderId" = ANY($1)`, [orders]);
    await db.query(`DELETE FROM sales_order_items WHERE "orderId" = ANY($1)`, [orders]);
    await db.query(`DELETE FROM audit_logs WHERE "refId" = ANY($1)`, [orders]);
    await db.query(`DELETE FROM sales_orders WHERE id = ANY($1)`, [orders]);
    await db.query(`DELETE FROM notifications WHERE type = 'stock.oversell' AND title = ANY($1)`, [codes]);
    await db.query(`DELETE FROM product_units WHERE "unitId" = $1`, [bundleUnit]);
    await db.query(`DELETE FROM units WHERE id = $1`, [bundleUnit]);
  });

  it("ແຄຊເຊຍຂາຍເກີນ → ປະຕິເສດ ບອກຈຳນວນທີ່ເຫຼືອ, ສະຕັອກບໍ່ປ່ຽນ", async () => {
    const r = await sell(cashier, [base(13)]);
    assert.equal(r.ok, false);
    assert.match(r.error!, /ສະຕັອກບໍ່ພໍ: .* — ພ້ອມຂາຍ 12 .*, ຂາຍ 13/);
    assert.deepEqual(r.shortages?.map((s) => [s.sellable, s.need]), [[12, 13]]);
    assert.equal(await stock(), 12);
  });

  it("ມັດ 1 (10) + ເສັ້ນ 3 ລວມກັນ = 13 > 12 → ປະຕິເສດ; ແຄຊເຊຍສົ່ງ allowOversell ເອງ → ຍັງປະຕິເສດ", async () => {
    const r = await sell(cashier, [{ productId, unitId: bundleUnit, qty: 1, unitPrice: 19000 }, base(3)]);
    assert.equal(r.ok, false);
    assert.equal(r.shortages?.[0].need, 13);
    const r2 = await sell(cashier, [base(13)], true);
    assert.equal(r2.ok, false);
    assert.equal(await stock(), 12);
  });

  it("ຂອງທີ່ໃບສັ່ງຂາຍຈອງ ຂາຍໜ້າຮ້ານບໍ່ໄດ້; ພໍດີພ້ອມຂາຍ → ໄດ້; ອອກບິນຈາກໃບນັ້ນເອງ → ໄດ້", async () => {
    const so = await reserve(5);
    const r = await sell(cashier, [base(8)]);
    assert.equal(r.ok, false);
    assert.match(r.error!, /ພ້ອມຂາຍ 7 /);
    assert.equal((await sell(cashier, [base(7)])).ok, true);
    assert.equal(await stock(), 5);
    const inv = await api.json<R>("POST", `/wholesale/orders/${so.id}/invoice`, { cookie: ws, json: { lines: [{ itemId: so.itemId, qty: 5 }] } });
    assert.equal(inv.ok, true, inv.error);
    if (inv.code) codes.push(inv.code);
    assert.equal(await stock(), 0);
  });

  it("ຂາຍສົ່ງ EDIT ອອກບິນເກີນສະຕັອກ (ສົ່ງ allowOversell) → ປະຕິເສດ", async () => {
    const so = await reserve(3);
    const inv = await api.json<R>("POST", `/wholesale/orders/${so.id}/invoice`, { cookie: ws, json: { lines: [{ itemId: so.itemId, qty: 3 }], allowOversell: true } });
    assert.equal(inv.ok, false);
    assert.match(inv.error!, /ສິນຄ້າໝົດ ຂາຍບໍ່ໄດ້/);
    await db.query(`UPDATE sales_orders SET status = 'CANCELLED' WHERE id = $1`, [so.id]);
  });

  it("2 ຄົນຂາຍ 5 ຊິ້ນສຸດທ້າຍພ້ອມກັນ → ສຳເລັດຄົນດຽວ", async () => {
    await setStock(5);
    const [a, b] = await Promise.all([sell(cashier, [base(5)]), sell(mgr, [base(5)])]);
    assert.equal([a.ok, b.ok].filter(Boolean).length, 1, `${a.error ?? ""} ${b.error ?? ""}`);
    assert.equal(await stock(), 0);
  });

  it("ຜູ້ຈັດການອະນຸຍາດ → ຂາຍໄດ້, ສະຕັອກຕິດລົບ, audit + ແຈ້ງເຕືອນ", async () => {
    const r = await sell(mgr, [base(2)], true);
    assert.equal(r.ok, true, r.error);
    assert.equal(await stock(), -2);
    const a = await db.query(`SELECT detail FROM audit_logs WHERE action = 'sale.oversell' AND "refId" = $1`, [r.id]);
    assert.equal(a.rows.length, 1);
    const n = await num(`SELECT COUNT(*)::int AS v FROM notifications WHERE type = 'stock.oversell' AND title = $1`, [r.code]);
    assert.ok(n >= 1, "ຕ້ອງມີແຈ້ງເຕືອນ");
    // ບໍ່ອະນຸຍາດ → ສະຕັອກຕິດລົບແລ້ວ ກໍຂາຍບໍ່ໄດ້
    assert.equal((await sell(mgr, [base(1)])).ok, false);
  });
});

describe("ຍົກເລີກບິນ: ເຫດຜົນ + ຄືນເງິນ + ໃບສັ່ງຂາຍ + ຖ້ຽວຈັດສົ່ງ", () => {
  const mgr2Id = `e2e_${randomUUID()}`; // ຜູ້ຈັດການ ທີ່ຍັງບໍ່ມີກະ
  let mgr2 = "";
  const vehicleId = `e2e_${randomUUID()}`;
  const tripId = `e2e_${randomUUID()}`;
  const orders: string[] = [];
  type C = { ok: boolean; refundLak?: number; error?: string };
  const cancel = (id: string, json: Record<string, unknown>, cookie = mgr2) => api.json<C>("POST", `/sales/${id}/cancel`, { cookie, json });
  const sell = async (qty: number, payments: Record<string, unknown>[]) => {
    const r = await api.json<{ ok: boolean; id: string; error?: string }>("POST", "/retail/sales", {
      cookie: cashier,
      json: { customerId, items: [{ productId, unitId: baseUnitId, qty, unitPrice: 2000 }], payments },
    });
    assert.equal(r.ok, true, r.error);
    return r.id;
  };
  const cash = (n: number) => [{ method: "CASH", currency: "LAK", amountReceived: n }];
  const row = async (id: string) => (await db.query(`SELECT status, "paidAmount" FROM sales WHERE id = $1`, [id])).rows[0];
  const acc = (id: string, code: string) =>
    num(
      `SELECT COALESCE(SUM(l.debit - l.credit), 0)::float AS v FROM journal_lines l JOIN journal_entries e ON e.id = l."entryId" JOIN accounts a ON a.id = l."accountId" WHERE e."refType" = 'sale' AND e."refId" = $1 AND a.code = $2`,
      [id, code]
    );

  before(async () => {
    await db.query(
      `INSERT INTO users (id, username, "passwordHash", name, role, "isActive", "tokenVersion", "updatedAt") VALUES ($1, $1, 'x', 'E2E manager 2', 'STAFF', true, 0, now())`,
      [mgr2Id]
    );
    await db.query(`INSERT INTO user_app_access (id, "userId", app, level) VALUES ($1, $2, 'retail', 'MANAGE')`, [`e2e_${randomUUID()}`, mgr2Id]);
    mgr2 = await cookieFor(mgr2Id);
    await db.query(`UPDATE products SET "stockQty" = 100 WHERE id = $1`, [productId]);
    const mine = await api.json<{ shift: { id: string } | null }>("GET", "/retail/shifts/mine", { cookie: cashier });
    if (!mine.shift) await api.json("POST", "/retail/shifts", { cookie: cashier, json: { openingCash: 0 } });
  });

  after(async () => {
    await db.query(`DELETE FROM delivery_stops WHERE "tripId" = $1`, [tripId]);
    await db.query(`DELETE FROM delivery_trips WHERE id = $1`, [tripId]);
    await db.query(`DELETE FROM vehicles WHERE id = $1`, [vehicleId]);
    await db.query(`UPDATE sales SET "salesOrderId" = NULL WHERE "salesOrderId" = ANY($1)`, [orders]);
    await db.query(`DELETE FROM sales_order_items WHERE "orderId" = ANY($1)`, [orders]);
    await db.query(`DELETE FROM audit_logs WHERE "refId" = ANY($1)`, [orders]);
    await db.query(`DELETE FROM sales_orders WHERE id = ANY($1)`, [orders]);
    const shifts = (await db.query(`SELECT id FROM cash_shifts WHERE "userId" = $1`, [mgr2Id])).rows.map((r) => r.id);
    const jv = (await db.query(`SELECT id FROM journal_entries WHERE "refType" = 'shift' AND "refId" = ANY($1)`, [shifts])).rows.map((r) => r.id);
    await db.query(`DELETE FROM journal_lines WHERE "entryId" = ANY($1)`, [jv]);
    await db.query(`DELETE FROM journal_entries WHERE id = ANY($1)`, [jv]);
    await db.query(`DELETE FROM audit_logs WHERE "userId" = $1 OR "refId" = ANY($2)`, [mgr2Id, shifts]);
    await db.query(`UPDATE payments SET "userId" = $2 WHERE "userId" = $1`, [mgr2Id, cashierId]); // ໃຫ້ cleanup ລວມລຶບຕາມບິນ
    await db.query(`UPDATE stock_movements SET "userId" = $2 WHERE "userId" = $1`, [mgr2Id, cashierId]);
    await db.query(`UPDATE journal_entries SET "userId" = $2 WHERE "userId" = $1`, [mgr2Id, cashierId]);
    await db.query(`DELETE FROM cash_shifts WHERE id = ANY($1)`, [shifts]);
    await db.query(`DELETE FROM user_app_access WHERE "userId" = $1`, [mgr2Id]);
    await db.query(`DELETE FROM users WHERE id = $1`, [mgr2Id]);
  });

  it("ບໍ່ມີເຫດຜົນ → ປະຕິເສດ; ແຄຊເຊຍ → 403", async () => {
    const id = await sell(1, cash(2000));
    assert.deepEqual(await cancel(id, {}), { ok: false, error: "ກະລຸນາໃສ່ເຫດຜົນທີ່ຍົກເລີກ" });
    assert.deepEqual(await cancel(id, { reason: "   " }), { ok: false, error: "ກະລຸນາໃສ່ເຫດຜົນທີ່ຍົກເລີກ" });
    assert.equal((await api.call("POST", `/sales/${id}/cancel`, { cookie: cashier, json: { reason: "x" } })).status, 403);
    assert.equal((await row(id)).status, "COMPLETED");
  });

  it("ບິນຈ່າຍສົດ: ຄືນເງິນສົດ ບໍ່ມີກະ → ປະຕິເສດ (ບໍ່ມີຫຍັງປ່ຽນ); ຄືນໂອນ → ໄດ້ ບໍ່ຕ້ອງມີກະ", async () => {
    const id = await sell(2, cash(4000));
    const before = await stock();
    assert.deepEqual(await cancel(id, { reason: "ລູກຄ້າບໍ່ເອົາ", refundMethod: "CASH" }), { ok: false, error: "ກະລຸນາເປີດກະກ່ອນຄືນເງິນສົດ" });
    assert.equal((await row(id)).status, "COMPLETED");
    assert.equal(await stock(), before);
    const r = await cancel(id, { reason: "ລູກຄ້າບໍ່ເອົາ", refundMethod: "TRANSFER" });
    assert.deepEqual(r, { ok: true, refundLak: 4000 });
    assert.equal(await stock(), before + 2);
    const s = await row(id);
    assert.deepEqual([s.status, Number(s.paidAmount)], ["CANCELLED", 0]);
    const refund = (await db.query(`SELECT method, amount, note FROM payments WHERE "saleId" = $1 AND amount < 0`, [id])).rows[0];
    assert.deepEqual([refund.method, Number(refund.amount)], ["TRANSFER", -4000]);
    assert.equal(await acc(id, "1201"), 0, "ລູກໜີ້ຂອງບິນຕ້ອງເປັນ 0");
    assert.equal(await acc(id, "1102"), -4000, "ທະນາຄານອອກ 4,000");
    const a = (await db.query(`SELECT detail FROM audit_logs WHERE action = 'sale.cancel' AND "refId" = $1`, [id])).rows[0].detail;
    assert.equal(a.reason, "ລູກຄ້າບໍ່ເອົາ");
    assert.equal(a.refundLak, 4000);
  });

  it("ມີກະ: ຄືນເງິນສົດ → ເງິນທີ່ຄວນມີໃນກະຫຼຸດລົງ, ບັນຊີເງິນສົດອອກ", async () => {
    assert.equal((await api.json<{ ok: boolean }>("POST", "/retail/shifts", { cookie: mgr2, json: { openingCash: 10000 } })).ok, true);
    const id = await sell(3, cash(6000));
    const cashIn = async () => (await api.json<{ openSummary: { cashInLak: number } }>("GET", "/retail/shifts", { cookie: mgr2 })).openSummary.cashInLak;
    const before = await cashIn();
    assert.deepEqual(await cancel(id, { reason: "ອອກບິນຜິດ", refundMethod: "CASH" }), { ok: true, refundLak: 6000 });
    assert.equal(await cashIn(), before - 6000);
    assert.equal(await acc(id, "1101"), 0, "ຮັບ 6,000 ແລ້ວຄືນ 6,000");
    assert.equal(await acc(id, "1201"), 0);
  });

  it("ບິນຕິດໜີ້ຈ່າຍບາງສ່ວນ: ຄືນສ່ວນທີ່ຈ່າຍ, ຍົກເລີກໜີ້ທີ່ເຫຼືອ; ບິນບໍ່ຈ່າຍ: ບໍ່ມີເງິນຄືນ", async () => {
    const id = await sell(3, cash(1000)); // 6,000 ຈ່າຍ 1,000
    assert.deepEqual(await cancel(id, { reason: "x", refundMethod: "TRANSFER" }), { ok: true, refundLak: 1000 });
    assert.equal(await acc(id, "1201"), 0);
    const id2 = await sell(1, []);
    assert.deepEqual(await cancel(id2, { reason: "x" }), { ok: true, refundLak: 0 });
    assert.equal((await db.query(`SELECT count(*)::int c FROM payments WHERE "saleId" = $1`, [id2])).rows[0].c, 0);
    assert.equal(await acc(id2, "1201"), 0);
  });

  it("2 ຄົນຍົກເລີກພ້ອມກັນ → ສຳເລັດຄັ້ງດຽວ, ຄືນເງິນຄັ້ງດຽວ", async () => {
    const id = await sell(1, cash(2000));
    const before = await stock();
    const rs = await Promise.all([cancel(id, { reason: "a", refundMethod: "TRANSFER" }), cancel(id, { reason: "b", refundMethod: "TRANSFER" })]);
    assert.equal(rs.filter((r) => r.ok).length, 1, JSON.stringify(rs));
    assert.equal(await stock(), before + 1);
    assert.equal((await db.query(`SELECT count(*)::int c FROM payments WHERE "saleId" = $1 AND amount < 0`, [id])).rows[0].c, 1);
  });

  it("ບິນຈາກໃບສັ່ງຂາຍ → ຈຳນວນກັບໄປໃບສັ່ງ (ເປີດ / ຈອງຄືນ), ອອກບິນໃໝ່ໄດ້", async () => {
    const soId = `e2e_${randomUUID()}`;
    const itemId = `e2e_${randomUUID()}`;
    orders.push(soId);
    await db.query(
      `INSERT INTO sales_orders (id, code, "customerId", "userId", status, subtotal, total, "updatedAt") VALUES ($1, $2, $3, $4, 'OPEN', 6000, 6000, now())`,
      [soId, `${TAG}-SOC`, customerId, wsId]
    );
    const unitName = (await db.query(`SELECT name FROM units WHERE id = $1`, [baseUnitId])).rows[0].name;
    await db.query(
      `INSERT INTO sales_order_items (id, "orderId", "productId", "unitId", "unitName", qty, "qtyBase", "unitPrice", total) VALUES ($1, $2, $3, $4, $5, 3, 3, 2000, 6000)`,
      [itemId, soId, productId, baseUnitId, unitName]
    );
    const inv = await api.json<{ ok: boolean; id: string; error?: string }>("POST", `/wholesale/orders/${soId}/invoice`, { cookie: ws, json: { lines: [{ itemId, qty: 3 }] } });
    assert.equal(inv.ok, true, inv.error);
    assert.equal((await db.query(`SELECT status FROM sales_orders WHERE id = $1`, [soId])).rows[0].status, "DELIVERED");
    assert.deepEqual(await cancel(inv.id, { reason: "ສົ່ງຜິດ" }), { ok: true, refundLak: 0 });
    const so = (await db.query(`SELECT o.status, i."deliveredQty" FROM sales_orders o JOIN sales_order_items i ON i."orderId" = o.id WHERE o.id = $1`, [soId])).rows[0];
    assert.deepEqual([so.status, Number(so.deliveredQty)], ["OPEN", 0]);
    const again = await api.json<{ ok: boolean; error?: string }>("POST", `/wholesale/orders/${soId}/invoice`, { cookie: ws, json: { lines: [{ itemId, qty: 3 }] } });
    assert.equal(again.ok, true, again.error);
  });

  it("ບິນໃນຖ້ຽວຈັດສົ່ງທີ່ຍັງບໍ່ຈົບ → ປະຕິເສດ ບອກລະຫັດຖ້ຽວ", async () => {
    const id = await sell(1, []);
    await db.query(`INSERT INTO vehicles (id, plate, name) VALUES ($1, $2, 'e2e')`, [vehicleId, `${TAG}-V`]);
    await db.query(
      `INSERT INTO delivery_trips (id, code, "vehicleId", "driverId", date, status, "createdById") VALUES ($1, $2, $3, $4, now(), 'IN_PROGRESS', $4)`,
      [tripId, `${TAG}-TRIP`, vehicleId, wsId]
    );
    await db.query(`INSERT INTO delivery_stops (id, "tripId", "saleId", seq) VALUES ($1, $2, $3, 1)`, [`e2e_${randomUUID()}`, tripId, id]);
    assert.deepEqual(await cancel(id, { reason: "x" }), { ok: false, error: `ບິນນີ້ຢູ່ໃນຖ້ຽວຈັດສົ່ງ ${TAG}-TRIP — ເອົາອອກຈາກຖ້ຽວກ່ອນ` });
    await db.query(`UPDATE delivery_trips SET status = 'DONE' WHERE id = $1`, [tripId]);
    assert.equal((await cancel(id, { reason: "x" })).ok, true, "ຖ້ຽວຈົບແລ້ວ → ຍົກເລີກໄດ້");
  });
});

describe("ລູກຄ້າໃນ POS: ຄົ້ນ + ເພີ່ມໃໝ່", () => {
  const made: string[] = [];
  const phone = `020${String(Date.now()).slice(-8)}`; // ເບີ test ບໍ່ຊ້ຳກັບຂໍ້ມູນຈິງ
  type R = { ok: boolean; created?: boolean; error?: string; customer?: { id: string; name: string; phone: string | null; priceTier: string; creditLimit: string; outstanding: number } };
  const add = async (json: Record<string, unknown>, cookie = cashier) => {
    const r = await api.json<R>("POST", "/retail/customers", { cookie, json });
    if (r.customer && !made.includes(r.customer.id)) made.push(r.customer.id);
    return r;
  };

  after(async () => {
    await db.query(`DELETE FROM audit_logs WHERE "refType" = 'customer' AND "refId" = ANY($1)`, [made]);
    await db.query(`DELETE FROM customers WHERE id = ANY($1)`, [made]);
  });

  it("ແຄຊເຊຍເພີ່ມໄດ້: ລາຄາຍ່ອຍ + ວົງເງິນ 0 ເຖິງຈະສົ່ງຄ່າອື່ນມາ; audit", async () => {
    const r = await add({ name: `${TAG} ລູກຄ້າ POS`, phone: `${phone.slice(0, 3)} ${phone.slice(3, 7)}-${phone.slice(7)}`, address: "ບ້ານ test", creditLimit: 999999, priceTier: "WHOLESALE_CASH" });
    assert.equal(r.ok, true, r.error);
    assert.equal(r.created, true);
    assert.deepEqual([r.customer!.priceTier, Number(r.customer!.creditLimit), r.customer!.outstanding], ["RETAIL", 0, 0]);
    const a = (await db.query(`SELECT detail FROM audit_logs WHERE action = 'customer.create' AND "refId" = $1`, [r.customer!.id])).rows;
    assert.equal(a.length, 1);
    assert.equal(a[0].detail.source, "pos");
  });

  it("ເບີຊ້ຳ (ຂຽນຕ່າງຮູບແບບ / +856) → ໄດ້ຄົນເດີມ ບໍ່ສ້າງໃໝ່", async () => {
    const r = await add({ name: "ຊື່ອື່ນ", phone: `+856 ${phone.slice(1)}` });
    assert.equal(r.ok, true);
    assert.equal(r.created, false);
    assert.equal(r.customer!.name, `${TAG} ລູກຄ້າ POS`);
    assert.equal(await num(`SELECT COUNT(*)::int AS v FROM customers WHERE name = $1`, ["ຊື່ອື່ນ"]), 0);
  });

  it("2 ເຄື່ອງເພີ່ມເບີໃໝ່ດຽວກັນພ້ອມກັນ → ໄດ້ລູກຄ້າຄົນດຽວ", async () => {
    const p2 = `030${String(Date.now()).slice(-7)}`;
    const [a, b] = await Promise.all([add({ name: `${TAG} ພ້ອມກັນ A`, phone: p2 }), add({ name: `${TAG} ພ້ອມກັນ B`, phone: p2 })]);
    assert.equal(a.customer!.id, b.customer!.id);
    assert.equal([a.created, b.created].filter(Boolean).length, 1);
  });

  it("ບໍ່ມີຊື່ / ເບີຜິດ → ປະຕິເສດ; ບໍ່ມີເບີ → ສ້າງໄດ້; ບໍ່ມີສິດໜ້າຮ້ານ → 403", async () => {
    assert.deepEqual(await add({ name: "  " }), { ok: false, error: "ກະລຸນາໃສ່ຊື່ລູກຄ້າ" });
    assert.deepEqual(await add({ name: "x", phone: "12ab" }), { ok: false, error: "ເບີໂທບໍ່ຖືກຕ້ອງ" });
    const r = await add({ name: `${TAG} ບໍ່ມີເບີ` });
    assert.equal(r.created, true);
    assert.equal((await api.call("POST", "/retail/customers", { cookie: outsider, json: { name: "x" } })).status, 403);
    assert.equal((await api.call("POST", "/retail/customers", { cookie: ws, json: { name: "x" } })).status, 403);
  });

  it("ຂໍ້ມູນ POS: ລູກຄ້າມີວົງເງິນ ແລະໜີ້ຄ້າງລວມທຸກ channel", async () => {
    const pos = await api.json<{ customers: { id: string; creditLimit: string; outstanding: number }[] }>("GET", "/retail/pos", { cookie: cashier });
    const c = pos.customers.find((x) => x.id === customerId)!;
    const owed = await num(
      `SELECT COALESCE(SUM(total - "paidAmount"), 0)::float AS v FROM sales WHERE "customerId" = $1 AND status = 'COMPLETED' AND "paymentStatus" IN ('UNPAID', 'PARTIAL')`,
      [customerId]
    );
    assert.equal(Number(c.creditLimit), 100000);
    assert.equal(c.outstanding, owed);
    assert.ok(pos.customers.some((x) => x.id === made[0]), "ລູກຄ້າໃໝ່ຂຶ້ນໃນ POS");
  });
});

describe("ຄຸມລາຄາ / ສ່ວນຫຼຸດ (POS)", () => {
  const quoteId = `e2e_${randomUUID()}`;
  const soId = `e2e_${randomUUID()}`;
  let hadSetting: string | null = null;
  type R = { ok: boolean; id?: string; error?: string; priceIssue?: { discountPct: number; maxPct: number; overLimit: boolean; belowCost: boolean } };
  const sell = (json: Record<string, unknown>, cookie = cashier) =>
    api.json<R>("POST", "/retail/sales", {
      cookie,
      json: { customerId, payments: [{ method: "TRANSFER", currency: "LAK", amountReceived: 1_000_000 }], ...json },
    });
  const items = (qty: number, unitPrice: number) => [{ productId, unitId: baseUnitId, qty, unitPrice }];
  const saleCount = () => num(`SELECT COUNT(*)::int AS v FROM sales WHERE "customerId" = $1`, [customerId]);
  const setCost = (n: number) => db.query(`UPDATE products SET "costPrice" = $2 WHERE id = $1`, [productId, n]);

  before(async () => {
    hadSetting = (await db.query(`SELECT value FROM settings WHERE key = 'pos_max_discount_pct'`)).rows[0]?.value ?? null;
    await db.query(`DELETE FROM settings WHERE key = 'pos_max_discount_pct'`); // ຄ່າເລີ່ມຕົ້ນ 5%
    await db.query(`UPDATE products SET "stockQty" = 1000, "costPrice" = 1000, "sellPrice" = 2000 WHERE id = $1`, [productId]);
    for (const cookie of [cashier, mgr]) {
      const mine = await api.json<{ shift: { id: string } | null }>("GET", "/retail/shifts/mine", { cookie });
      if (!mine.shift) await api.json("POST", "/retail/shifts", { cookie, json: { openingCash: 0 } });
    }
  });

  after(async () => {
    await db.query(`DELETE FROM settings WHERE key = 'pos_max_discount_pct'`);
    if (hadSetting !== null) await db.query(`INSERT INTO settings (key, value, "updatedAt") VALUES ('pos_max_discount_pct', $1, now())`, [hadSetting]);
    await db.query(`UPDATE quotations SET "saleId" = NULL WHERE id = $1`, [quoteId]);
    await db.query(`DELETE FROM quotation_items WHERE "quotationId" = $1`, [quoteId]);
    await db.query(`DELETE FROM quotations WHERE id = $1`, [quoteId]);
    await db.query(`UPDATE sales SET "salesOrderId" = NULL WHERE "salesOrderId" = $1`, [soId]);
    await db.query(`DELETE FROM sales_order_items WHERE "orderId" = $1`, [soId]);
    await db.query(`DELETE FROM audit_logs WHERE "refId" = $1`, [soId]);
    await db.query(`DELETE FROM sales_orders WHERE id = $1`, [soId]);
    await setCost(1000);
  });

  it("ຂໍ້ມູນ POS ມີ maxDiscountPct = 5 (ຄ່າເລີ່ມຕົ້ນ)", async () => {
    assert.equal((await api.json<{ maxDiscountPct: number }>("GET", "/retail/pos", { cookie: cashier })).maxDiscountPct, 5);
  });

  it("ແຄຊເຊຍ: ຫຼຸດ 4% ໄດ້; ຫຼຸດ 8% → ປະຕິເສດ ບໍ່ບັນທຶກຫຍັງ", async () => {
    assert.equal((await sell({ items: items(10, 2000), discount: 800 })).ok, true);
    const before = await saleCount();
    const r = await sell({ items: items(10, 2000), discount: 1600 });
    assert.equal(r.ok, false);
    assert.equal(r.error, "ສ່ວນຫຼຸດລວມ 8% ເກີນ 5%");
    assert.deepEqual(r.priceIssue, { discountPct: 8, maxPct: 5, overLimit: true, belowCost: false });
    assert.equal(await saleCount(), before);
  });

  it("ແກ້ລາຄາ: 1,900 (5%) ໄດ້; 1,850 (7.5%) → ປະຕິເສດ; ແຄຊເຊຍສົ່ງ allowPriceOverride ເອງ → ຍັງປະຕິເສດ", async () => {
    assert.equal((await sell({ items: items(10, 1900) })).ok, true);
    assert.equal((await sell({ items: items(10, 1850) })).error, "ສ່ວນຫຼຸດລວມ 7.5% ເກີນ 5%");
    assert.equal((await sell({ items: items(10, 1850), allowPriceOverride: true })).ok, false);
  });

  it("ຕ່ຳກວ່າຕົ້ນທຶນ (ເຖິງຫຼຸດບໍ່ເຖິງ 5%) → ປະຕິເສດ, ບໍ່ບອກຕົວເລກຕົ້ນທຶນ; ສ່ວນຫຼຸດທ້າຍບິນກໍນັບ", async () => {
    await setCost(1950);
    const r = await sell({ items: items(10, 1940) });
    assert.equal(r.ok, false);
    assert.match(r.error!, /ຕ່ຳກວ່າຕົ້ນທຶນ/);
    assert.ok(!JSON.stringify(r).includes("1950") && !JSON.stringify(r).includes("1,950"), "ຕ້ອງບໍ່ສົ່ງຕົ້ນທຶນ");
    assert.deepEqual(r.priceIssue, { discountPct: 3, maxPct: 5, overLimit: false, belowCost: true });
    const bill = await sell({ items: items(10, 2000), discount: 1000 }); // 19,000 < ທຶນ 19,500
    assert.equal(bill.error, "ຍອດບິນຕ່ຳກວ່າຕົ້ນທຶນ");
    await setCost(1000);
  });

  it("ຜູ້ຈັດການອະນຸຍາດ → ຂາຍໄດ້ + audit sale.priceOverride", async () => {
    const r = await sell({ items: items(10, 1500), allowPriceOverride: true }, mgr);
    assert.equal(r.ok, true, r.error);
    const a = (await db.query(`SELECT detail FROM audit_logs WHERE action = 'sale.priceOverride' AND "refId" = $1`, [r.id])).rows[0]?.detail;
    assert.equal(a?.discountPct, 25);
    assert.equal(a?.maxPct, 5);
    assert.equal((await sell({ items: items(10, 1500) }, mgr)).ok, false, "ບໍ່ໝາຍອະນຸຍາດ → ຍັງປະຕິເສດ");
  });

  it("ຂາຍຈາກໃບສະເໜີ: ລາຄາໃບສະເໜີ (1,500) ເປັນລາຄາປົກກະຕິ → ແຄຊເຊຍຂາຍໄດ້", async () => {
    await db.query(
      `INSERT INTO quotations (id, code, "customerId", "userId", status, subtotal, total) VALUES ($1, $2, $3, $4, 'OPEN', 15000, 15000)`,
      [quoteId, `${TAG}-QT`, customerId, wsId]
    );
    const unitName = (await db.query(`SELECT name FROM units WHERE id = $1`, [baseUnitId])).rows[0].name;
    await db.query(
      `INSERT INTO quotation_items (id, "quotationId", "productId", "unitId", "unitName", qty, "unitPrice", total) VALUES ($1, $2, $3, $4, $5, 10, 1500, 15000)`,
      [`e2e_${randomUUID()}`, quoteId, productId, baseUnitId, unitName]
    );
    const r = await sell({ items: items(10, 1500), quoteId });
    assert.equal(r.ok, true, r.error);
  });

  it("ອອກບິນຂາຍສົ່ງຈາກໃບສັ່ງ ບໍ່ຖືກກວດລາຄາ", async () => {
    await db.query(
      `INSERT INTO sales_orders (id, code, "customerId", "userId", status, subtotal, total, "updatedAt") VALUES ($1, $2, $3, $4, 'OPEN', 10000, 10000, now())`,
      [soId, `${TAG}-SOP`, customerId, wsId]
    );
    const itemId = `e2e_${randomUUID()}`;
    await db.query(
      `INSERT INTO sales_order_items (id, "orderId", "productId", "unitId", "unitName", qty, "qtyBase", "unitPrice", total) VALUES ($1, $2, $3, $4, 'pc', 10, 10, 1000, 10000)`,
      [itemId, soId, productId, baseUnitId]
    );
    const inv = await api.json<R>("POST", `/wholesale/orders/${soId}/invoice`, { cookie: ws, json: { lines: [{ itemId, qty: 10 }] } });
    assert.equal(inv.ok, true, inv.error);
  });

  it("ຕັ້ງ 0% → ທຸກສ່ວນຫຼຸດຕ້ອງໃຫ້ຫົວໜ້າອະນຸຍາດ", async () => {
    await db.query(`INSERT INTO settings (key, value, "updatedAt") VALUES ('pos_max_discount_pct', '0', now())`);
    assert.equal((await sell({ items: items(1, 2000), discount: 1 })).error, "ສ່ວນຫຼຸດລວມ 0.05% ເກີນ 0%");
    assert.equal((await sell({ items: items(1, 2000) })).ok, true);
  });
});

describe("ໃບສະເໜີຂອງລູກຄ້າໂຄງການ ຂາຍໜ້າຮ້ານບໍ່ໄດ້", () => {
  const projId = `e2e_${randomUUID()}`;
  const quoteId = `e2e_${randomUUID()}`;

  before(async () => {
    await db.query(`INSERT INTO customers (id, name, "creditLimit", "isActive", "priceTier") VALUES ($1, $2, 0, true, 'PROJECT')`, [projId, `${TAG}-proj`]);
    await db.query(
      `INSERT INTO quotations (id, code, "customerId", "userId", status, subtotal, total) VALUES ($1, $2, $3, $4, 'OPEN', 2000, 2000)`,
      [quoteId, `${TAG}-QTP`, projId, wsId]
    );
    const unitName = (await db.query(`SELECT name FROM units WHERE id = $1`, [baseUnitId])).rows[0].name;
    await db.query(
      `INSERT INTO quotation_items (id, "quotationId", "productId", "unitId", "unitName", qty, "unitPrice", total) VALUES ($1, $2, $3, $4, $5, 1, 2000, 2000)`,
      [`e2e_${randomUUID()}`, quoteId, productId, baseUnitId, unitName]
    );
    const mine = await api.json<{ shift: { id: string } | null }>("GET", "/retail/shifts/mine", { cookie: cashier });
    if (!mine.shift) await api.json("POST", "/retail/shifts", { cookie: cashier, json: { openingCash: 0 } });
  });

  after(async () => {
    await db.query(`DELETE FROM quotation_items WHERE "quotationId" = $1`, [quoteId]);
    await db.query(`DELETE FROM quotations WHERE id = $1`, [quoteId]);
    await db.query(`DELETE FROM customers WHERE id = $1`, [projId]);
  });

  it("ໜ້າ POS ບໍ່ໂຫຼດໃບສະເໜີ (quoteBlocked); ຂາຍດ້ວຍ quoteId → ປະຕິເສດ ບໍ່ມີບິນ", async () => {
    const pos = await api.json<{ initialQuote: unknown; quoteBlocked: boolean }>("GET", `/retail/pos?quote=${quoteId}`, { cookie: cashier });
    assert.equal(pos.initialQuote, null);
    assert.equal(pos.quoteBlocked, true);
    const r = await api.json<{ ok: boolean; error?: string }>("POST", "/retail/sales", {
      cookie: cashier,
      json: { customerId: projId, quoteId, items: [{ productId, unitId: baseUnitId, qty: 1, unitPrice: 2000 }], payments: [{ method: "CASH", currency: "LAK", amountReceived: 2000 }] },
    });
    assert.deepEqual(r, { ok: false, error: "ໃບສະເໜີຂອງລູກຄ້າໂຄງການ ຂາຍໜ້າຮ້ານບໍ່ໄດ້ — ອອກບິນຜ່ານໃບສັ່ງຂາຍ" });
    assert.equal(await num(`SELECT COUNT(*)::int AS v FROM sales WHERE "customerId" = $1`, [projId]), 0);
    assert.equal((await db.query(`SELECT status FROM quotations WHERE id = $1`, [quoteId])).rows[0].status, "OPEN");
  });
});
