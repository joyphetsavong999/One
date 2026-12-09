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
const categoryId = `e2e_${randomUUID()}`;
const productId = `e2e_${randomUUID()}`;
let baseUnitId = "";
let shiftId = "";
let saleId = "";
let saleCode = "";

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
  api = await startApi(4108);
});

after(async () => {
  api?.stop();
  try {
    const testUsers = [cashierId, mgrId, wsId, outsiderId];
    const sales = (await db.query(`SELECT id FROM sales WHERE "customerId" = $1`, [customerId])).rows.map((r) => r.id);
    const shifts = (await db.query(`SELECT id, code FROM cash_shifts WHERE "userId" = ANY($1)`, [testUsers])).rows;
    const jv = (
      await db.query(`SELECT id FROM journal_entries WHERE ("refType" = 'sale' AND "refId" = ANY($1)) OR ("refType" = 'shift' AND "refId" = ANY($2))`, [sales, shifts.map((s) => s.id)])
    ).rows.map((r) => r.id);
    await db.query(`DELETE FROM journal_lines WHERE "entryId" = ANY($1)`, [jv]);
    await db.query(`DELETE FROM journal_entries WHERE id = ANY($1)`, [jv]);
    await db.query(`DELETE FROM notifications WHERE type = 'shift.diff' AND title = ANY($1)`, [shifts.map((s) => s.code)]);
    await db.query(`DELETE FROM printed_docs WHERE "saleId" = ANY($1)`, [sales]);
    await db.query(`DELETE FROM payments WHERE "saleId" = ANY($1)`, [sales]);
    await db.query(`DELETE FROM stock_movements WHERE "productId" = $1`, [productId]);
    await db.query(`DELETE FROM sale_items WHERE "saleId" = ANY($1)`, [sales]);
    await db.query(`DELETE FROM sales WHERE id = ANY($1)`, [sales]);
    await db.query(`DELETE FROM cash_shifts WHERE id = ANY($1)`, [shifts.map((s) => s.id)]);
    await db.query(`DELETE FROM audit_logs WHERE "refId" = ANY($1) OR "userId" = ANY($2)`, [[...sales, ...shifts.map((s) => s.id)], testUsers]);
    await db.query(`DELETE FROM products WHERE id = $1`, [productId]);
    await db.query(`DELETE FROM categories WHERE id = $1`, [categoryId]);
    await db.query(`DELETE FROM customers WHERE id = $1`, [customerId]);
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

  it("ຮັບຄືນ 1 (MANAGE) → ຄືນເງິນ 2,000, ສະຕັອກ 8; ຄືນເກີນບໍ່ໄດ້", async () => {
    const items = (await db.query(`SELECT id FROM sale_items WHERE "saleId" = $1`, [saleId])).rows;
    assert.deepEqual(await api.json("POST", `/sales/${saleId}/return`, { cookie: mgr, json: { items: [{ saleItemId: items[0].id, qty: 5 }] } }), {
      ok: false,
      error: "ຈຳນວນຄືນຫຼາຍກວ່າທີ່ຂາຍ",
    });
    assert.deepEqual(await api.json("POST", `/sales/${saleId}/return`, { cookie: mgr, json: { items: [{ saleItemId: items[0].id, qty: 1 }] } }), { ok: true, refundLak: 2000 });
    assert.equal(await stock(), 8);
    assert.deepEqual([Number((await saleRow()).total), Number((await saleRow()).paidAmount)], [4000, 4000]);
    await saleJournalBalanced();
  });

  it("ຍົກເລີກບິນ (MANAGE) → ສະຕັອກຄືນ 10; ຍົກເລີກ / ຮັບຊຳລະຊ້ຳບໍ່ໄດ້", async () => {
    assert.deepEqual(await api.json("POST", `/sales/${saleId}/cancel`, { cookie: mgr }), { ok: true });
    assert.equal(await stock(), 10);
    assert.equal((await saleRow()).status, "CANCELLED");
    assert.deepEqual(await api.json("POST", `/sales/${saleId}/cancel`, { cookie: mgr }), { ok: false, error: "ບິນນີ້ຖືກຍົກເລີກແລ້ວ" });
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
    money: { sale: { cashLak: number }; refund: { cashLak: number } };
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
    assert.equal(mine.money.refund.cashLak, -2000);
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
