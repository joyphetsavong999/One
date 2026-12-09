// E2E ຂອງ api ແອັບຂາຍສົ່ງ: ສິດ, ໃບສະເໜີລາຄາ → ໃບສັ່ງຂາຍ (ຈອງສະຕັອກ) → ອອກບິນເປັນງວດ
// (ຕັດສະຕັອກ + ການຊຳລະ + ບັນຊີ + ສ່ວນຫຼຸດຕາມສັດສ່ວນ + ວົງເງິນເຄຣດິດ), ຍົກເລີກ, ລູກໜີ້
// ອອກບິນດ້ວຍຜູ້ໃຊ້ test (ບໍ່ມີກະເປີດ) — ບໍ່ແຕະກະເງິນຂອງເຈົ້າຂອງຮ້ານ
import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { cookieFor, newDb, ownerOf, startApi, type Api } from "./helpers.mts";

const TAG = `E2EWS${Date.now()}`;
const db = newDb();
let api: Api;
let ownerCookie = "";
const wsId = `e2e_${randomUUID()}`; // ສິດ ຂາຍສົ່ງ EDIT
const outsiderId = `e2e_${randomUUID()}`;
let wsCookie = "";
const customerId = `e2e_${randomUUID()}`;
const categoryId = `e2e_${randomUUID()}`;
const productId = `e2e_${randomUUID()}`;
let baseUnitId = "";
let orderId = "";
let itemId = "";

type Quote = { id: string; code: string; status: string; note: string | null; total: string };
type Order = { id: string; code: string; status: string; items: { id: string; deliveredQty: string }[]; sales: { id: string; code: string }[] };

const num = async (sql: string, p: unknown[]) => Number((await db.query(sql, p)).rows[0].v);
const stock = () => num(`SELECT "stockQty"::float AS v FROM products WHERE id = $1`, [productId]);
const quotes = async () => (await api.json<{ quotes: Quote[] }>("GET", "/wholesale/quotes", { cookie: wsCookie })).quotes.filter((q) => q.note === TAG);
const order = async (id = orderId) => (await api.json<Order[]>("GET", "/wholesale/orders", { cookie: wsCookie })).find((o) => o.id === id)!;
const reserved = async () =>
  (await api.json<{ products: { id: string; reserved: number }[] }>("GET", "/warehouse/stock", { cookie: ownerCookie })).products.find((p) => p.id === productId)!.reserved;

/** ສ້າງໃບສະເໜີ (6 × 2,000, ສ່ວນຫຼຸດ 1,200) ແລ້ວຢືນຢັນເປັນໃບສັ່ງຂາຍ */
async function newOrder(): Promise<string> {
  const before = new Set((await quotes()).map((q) => q.id));
  const r = await api.json("POST", "/wholesale/quotes", {
    cookie: wsCookie,
    json: { customerId, discount: 1200, note: TAG, items: [{ productId, unitId: baseUnitId, qty: 6, unitPrice: 2000 }] },
  });
  assert.deepEqual(r, { ok: true });
  const q = (await quotes()).find((x) => !before.has(x.id))!;
  const o = await api.json<{ ok: boolean; code?: string }>("POST", `/wholesale/quotes/${q.id}/order`, { cookie: wsCookie });
  assert.equal(o.ok, true);
  assert.match(o.code!, /^SO-/);
  return (await api.json<Order[]>("GET", "/wholesale/orders", { cookie: wsCookie })).find((x) => x.code === o.code)!.id;
}

before(async () => {
  await db.connect();
  const owner = await ownerOf(db);
  ownerCookie = await cookieFor(owner.id, owner.tokenVersion);
  for (const [id, name] of [[wsId, "E2E wholesale"], [outsiderId, "E2E outsider"]]) {
    await db.query(
      `INSERT INTO users (id, username, "passwordHash", name, role, "isActive", "tokenVersion", "updatedAt") VALUES ($1, $1, 'x', $2, 'STAFF', true, 0, now())`,
      [id, name]
    );
  }
  await db.query(`INSERT INTO user_app_access (id, "userId", app, level) VALUES ($1, $2, 'wholesale', 'EDIT')`, [`e2e_${randomUUID()}`, wsId]);
  wsCookie = await cookieFor(wsId);
  baseUnitId = (await db.query(`SELECT id FROM units LIMIT 1`)).rows[0].id;
  await db.query(`INSERT INTO categories (id, name) VALUES ($1, $2)`, [categoryId, TAG]);
  await db.query(
    `INSERT INTO products (id, sku, name, "categoryId", "baseUnitId", "costPrice", "sellPrice", "stockQty", "minStock", "updatedAt") VALUES ($1, $2, $2, $3, $4, 1000, 2000, 10, 0, now())`,
    [productId, TAG, categoryId, baseUnitId]
  );
  // ວົງເງິນເຄຣດິດ 5,000
  await db.query(`INSERT INTO customers (id, name, "creditLimit", "isActive", "priceTier") VALUES ($1, $2, 5000, true, 'WHOLESALE_CREDIT')`, [customerId, TAG]);
  api = await startApi(4107);
});

after(async () => {
  api?.stop();
  try {
    const orders = (await db.query(`SELECT id FROM sales_orders WHERE "customerId" = $1`, [customerId])).rows.map((r) => r.id);
    const sales = (await db.query(`SELECT id FROM sales WHERE "customerId" = $1`, [customerId])).rows.map((r) => r.id);
    const qts = (await db.query(`SELECT id FROM quotations WHERE note = $1`, [TAG])).rows.map((r) => r.id);
    const jv = (await db.query(`SELECT id FROM journal_entries WHERE "refType" = 'sale' AND "refId" = ANY($1)`, [sales])).rows.map((r) => r.id);
    await db.query(`DELETE FROM journal_lines WHERE "entryId" = ANY($1)`, [jv]);
    await db.query(`DELETE FROM journal_entries WHERE id = ANY($1)`, [jv]);
    await db.query(`DELETE FROM payments WHERE "saleId" = ANY($1)`, [sales]);
    await db.query(`DELETE FROM stock_movements WHERE "productId" = $1`, [productId]);
    await db.query(`DELETE FROM sale_items WHERE "saleId" = ANY($1)`, [sales]);
    await db.query(`UPDATE quotations SET "saleId" = NULL WHERE id = ANY($1)`, [qts]);
    await db.query(`DELETE FROM sales WHERE id = ANY($1)`, [sales]);
    await db.query(`DELETE FROM sales_order_items WHERE "orderId" = ANY($1)`, [orders]);
    await db.query(`DELETE FROM sales_orders WHERE id = ANY($1)`, [orders]);
    await db.query(`DELETE FROM quotation_items WHERE "quotationId" = ANY($1)`, [qts]);
    await db.query(`DELETE FROM quotations WHERE id = ANY($1)`, [qts]);
    await db.query(`DELETE FROM audit_logs WHERE "refId" = ANY($1) OR "userId" = ANY($2)`, [[...orders, ...sales, ...qts], [wsId, outsiderId]]);
    await db.query(`DELETE FROM products WHERE id = $1`, [productId]);
    await db.query(`DELETE FROM categories WHERE id = $1`, [categoryId]);
    await db.query(`DELETE FROM customers WHERE id = $1`, [customerId]);
    await db.query(`DELETE FROM users WHERE id = ANY($1)`, [[wsId, outsiderId]]);
  } finally {
    await db.end();
  }
});

describe("ສິດ", () => {
  it("ບໍ່ login → 401, ບໍ່ມີສິດ → 403", async () => {
    assert.equal((await api.call("GET", "/wholesale/quotes")).status, 401);
    const cookie = await cookieFor(outsiderId);
    for (const p of ["/wholesale/quotes", "/wholesale/orders", "/wholesale/debtors"]) {
      assert.equal((await api.call("GET", p, { cookie })).status, 403, p);
    }
    assert.equal((await api.call("POST", "/wholesale/quotes", { cookie, json: {} })).status, 403);
  });

  it("ສິດ EDIT ຍົກເລີກໃບສັ່ງຂາຍບໍ່ໄດ້ (MANAGE)", async () => {
    assert.equal((await api.call("POST", "/wholesale/orders/x/cancel", { cookie: wsCookie })).status, 403);
  });
});

describe("ໃບສະເໜີລາຄາ", () => {
  it("ຂໍ້ມູນບໍ່ຄົບ / ສ່ວນຫຼຸດເກີນຍອດ → ປະຕິເສດ", async () => {
    assert.deepEqual(await api.json("POST", "/wholesale/quotes", { cookie: wsCookie, json: { customerId } }), { ok: false, error: "ຂໍ້ມູນບໍ່ຄົບຖ້ວນ" });
    assert.deepEqual(
      await api.json("POST", "/wholesale/quotes", { cookie: wsCookie, json: { customerId, discount: 99999, note: TAG, items: [{ productId, unitId: baseUnitId, qty: 1, unitPrice: 2000 }] } }),
      { ok: false, error: "ສ່ວນຫຼຸດເກີນຍອດ" }
    );
  });

  it("ໃບບໍ່ມີລູກຄ້າໃນລະບົບ → ເປັນໃບສັ່ງຂາຍບໍ່ໄດ້; ຍົກເລີກໃບໄດ້ຄັ້ງດຽວ", async () => {
    assert.deepEqual(
      await api.json("POST", "/wholesale/quotes", { cookie: wsCookie, json: { customerName: "walk-in", note: TAG, items: [{ productId, unitId: baseUnitId, qty: 1, unitPrice: 2000 }] } }),
      { ok: true }
    );
    const q = (await quotes())[0];
    const r = await api.json("POST", `/wholesale/quotes/${q.id}/order`, { cookie: wsCookie });
    assert.equal(r.ok, false);
    assert.match(r.error!, /ລູກຄ້າໃນລະບົບ/);
    assert.deepEqual(await api.json("POST", `/wholesale/quotes/${q.id}/cancel`, { cookie: wsCookie }), { ok: true });
    assert.deepEqual(await api.json("POST", `/wholesale/quotes/${q.id}/cancel`, { cookie: wsCookie }), { ok: false, error: "ຍົກເລີກໄດ້ສະເພາະໃບທີ່ຍັງລໍຖ້າ" });
  });
});

describe("ໃບສັ່ງຂາຍ → ອອກບິນເປັນງວດ", () => {
  it("ຢືນຢັນໃບສະເໜີ → ໃບສັ່ງຂາຍ ຈອງສະຕັອກ 6; ໃຊ້ໃບສະເໜີຊ້ຳບໍ່ໄດ້", async () => {
    orderId = await newOrder();
    const o = await order();
    assert.equal(o.status, "OPEN");
    itemId = o.items[0].id;
    assert.equal(await reserved(), 6);
    assert.equal(await stock(), 10);
    const accepted = (await quotes()).find((q) => q.status === "ACCEPTED")!;
    const again = await api.json("POST", `/wholesale/quotes/${accepted.id}/order`, { cookie: wsCookie });
    assert.equal(again.ok, false);
  });

  it("ຈຳນວນເກີນທີ່ເຫຼືອ / ບໍ່ໃສ່ຈຳນວນ → ປະຕິເສດ", async () => {
    assert.deepEqual(await api.json("POST", `/wholesale/orders/${orderId}/invoice`, { cookie: wsCookie, json: { lines: [{ itemId, qty: 7 }] } }), {
      ok: false,
      error: "ຈຳນວນເກີນທີ່ຍັງເຫຼືອໃນໃບສັ່ງຂາຍ",
    });
    assert.deepEqual(await api.json("POST", `/wholesale/orders/${orderId}/invoice`, { cookie: wsCookie, json: { lines: [{ itemId, qty: 0 }] } }), {
      ok: false,
      error: "ກະລຸນາໃສ່ຈຳນວນຢ່າງໜ້ອຍ 1 ລາຍການ",
    });
  });

  it("ງວດ 1: 4 ຊິ້ນ ຈ່າຍ 4,000 → ບິນ 7,200 (ສ່ວນຫຼຸດ 800) ຕິດໜີ້ 3,200; ສະຕັອກ 6, ຈອງ 2, PARTIAL, ບັນຊີສົມດຸນ", async () => {
    const r = await api.json<{ ok: boolean; code?: string; changeLak?: number }>("POST", `/wholesale/orders/${orderId}/invoice`, {
      cookie: wsCookie,
      json: { lines: [{ itemId, qty: 4 }], payments: [{ method: "CASH", currency: "LAK", amountReceived: 4000 }] },
    });
    assert.equal(r.ok, true);
    assert.match(r.code!, /^INV-/);
    assert.equal(r.changeLak, 0);
    const sale = (await db.query(`SELECT * FROM sales WHERE code = $1`, [r.code])).rows[0];
    assert.equal(sale.channel, "WHOLESALE");
    assert.equal(sale.salesOrderId, orderId);
    assert.equal(sale.shiftId, null);
    assert.equal(sale.paymentStatus, "PARTIAL");
    assert.deepEqual([Number(sale.subtotal), Number(sale.discount), Number(sale.total), Number(sale.paidAmount)], [8000, 800, 7200, 4000]);
    assert.equal(await stock(), 6);
    assert.equal(await reserved(), 2);
    const o = await order();
    assert.equal(o.status, "PARTIAL");
    assert.equal(Number(o.items[0].deliveredQty), 4);
    const jv = await db.query(
      `SELECT SUM(l.debit)::float AS dr, SUM(l.credit)::float AS cr FROM journal_lines l JOIN journal_entries e ON e.id = l."entryId" WHERE e."refType" = 'sale' AND e."refId" = $1`,
      [sale.id]
    );
    assert.ok(jv.rows[0].dr > 0);
    assert.equal(jv.rows[0].dr, jv.rows[0].cr);
    const debtors = await api.json<{ id: string }[]>("GET", "/wholesale/debtors", { cookie: wsCookie });
    assert.ok(debtors.some((d) => d.id === sale.id));
  });

  it("ງວດ 2 ບໍ່ຈ່າຍ: ໜີ້ 3,200 + 3,600 ເກີນວົງເງິນ 5,000 → ປະຕິເສດ, ບໍ່ມີຫຍັງປ່ຽນ", async () => {
    assert.deepEqual(await api.json("POST", `/wholesale/orders/${orderId}/invoice`, { cookie: wsCookie, json: { lines: [{ itemId, qty: 2 }] } }), {
      ok: false,
      error: "ເກີນວົງເງິນເຄຣດິດຂອງລູກຄ້າ",
    });
    assert.equal(await stock(), 6);
    assert.equal((await order()).status, "PARTIAL");
  });

  it("ງວດ 2 ຈ່າຍຄົບ (ທອນ 400) → DELIVERED, ຈອງ 0; ຍົກເລີກບໍ່ໄດ້ແລ້ວ", async () => {
    const r = await api.json<{ ok: boolean; changeLak?: number }>("POST", `/wholesale/orders/${orderId}/invoice`, {
      cookie: wsCookie,
      json: { lines: [{ itemId, qty: 2 }], payments: [{ method: "CASH", amountReceived: 4000 }] },
    });
    assert.deepEqual(r.ok && r.changeLak, 400);
    assert.equal(await stock(), 4);
    assert.equal(await reserved(), 0);
    const o = await order();
    assert.equal(o.status, "DELIVERED");
    assert.equal(o.sales.length, 2);
    assert.deepEqual(await api.json("POST", `/wholesale/orders/${orderId}/invoice`, { cookie: wsCookie, json: { lines: [{ itemId, qty: 1 }] } }), {
      ok: false,
      error: "ໃບສັ່ງຂາຍນີ້ປິດແລ້ວ",
    });
    assert.deepEqual(await api.json("POST", `/wholesale/orders/${orderId}/cancel`, { cookie: ownerCookie }), { ok: false, error: "ໃບສັ່ງຂາຍນີ້ປິດແລ້ວ" });
  });

  it("ຍົກເລີກໃບສັ່ງຂາຍ (MANAGE) → ປ່ອຍສະຕັອກທີ່ຈອງ", async () => {
    const id = await newOrder();
    assert.equal(await reserved(), 6);
    assert.deepEqual(await api.json("POST", `/wholesale/orders/${id}/cancel`, { cookie: ownerCookie }), { ok: true });
    assert.equal((await order(id)).status, "CANCELLED");
    assert.equal(await reserved(), 0);
    assert.equal(await stock(), 4);
  });
});
