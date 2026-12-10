// E2E ຂອງ api ແອັບສາງ: ສິດ (VIEW / EDIT / MANAGE), ປັບສະຕັອກ (ສະຕັອກ + ບັນຊີ + ແຈ້ງເຕືອນໃກ້ໝົດ),
// ຮອບນັບສະຕັອກ (ເລີ່ມ → ບັນທຶກ → ປັບ / ຍົກເລີກ), ໃບຈັດເຄື່ອງ, ສິນຄ້າໃກ້ໝົດ
import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { cookieFor, newDb, ownerOf, startApi, type Api } from "./helpers.mts";

const TAG = `E2EWH${Date.now()}`;
const db = newDb();
let api: Api;
let ownerCookie = "";
const whId = `e2e_${randomUUID()}`; // ສິດ ສາງ EDIT
const outsiderId = `e2e_${randomUUID()}`;
let whCookie = "";
const categoryId = `e2e_${randomUUID()}`; // ໝວດຂອງ test → ຮອບນັບມີແຕ່ສິນຄ້າ test
const productId = `e2e_${randomUUID()}`;
let countId = "";

const num = async (sql: string, p: unknown[]) => Number((await db.query(sql, p)).rows[0].v);
const stock = () => num(`SELECT "stockQty"::float AS v FROM products WHERE id = $1`, [productId]);

before(async () => {
  await db.connect();
  const owner = await ownerOf(db);
  ownerCookie = await cookieFor(owner.id, owner.tokenVersion);
  for (const [id, name] of [[whId, "E2E warehouse"], [outsiderId, "E2E outsider"]]) {
    await db.query(
      `INSERT INTO users (id, username, "passwordHash", name, role, "isActive", "tokenVersion", "updatedAt") VALUES ($1, $1, 'x', $2, 'STAFF', true, 0, now())`,
      [id, name]
    );
  }
  await db.query(`INSERT INTO user_app_access (id, "userId", app, level) VALUES ($1, $2, 'warehouse', 'EDIT')`, [`e2e_${randomUUID()}`, whId]);
  whCookie = await cookieFor(whId);
  const baseUnitId = (await db.query(`SELECT id FROM units LIMIT 1`)).rows[0].id;
  await db.query(`INSERT INTO categories (id, name) VALUES ($1, $2)`, [categoryId, TAG]);
  // ສະຕັອກ 10, ຈຸດສັ່ງຊື້ 5 → ປັບເປັນ 3 ຕ້ອງແຈ້ງເຕືອນໃກ້ໝົດ
  await db.query(
    `INSERT INTO products (id, sku, name, "categoryId", "baseUnitId", "costPrice", "sellPrice", "stockQty", "minStock", "updatedAt") VALUES ($1, $2, $2, $3, $4, 1000, 2000, 10, 5, now())`,
    [productId, TAG, categoryId, baseUnitId]
  );
  api = await startApi(4106);
});

after(async () => {
  api?.stop();
  try {
    const counts = await db.query(`SELECT id FROM stock_counts WHERE note = $1`, [TAG]);
    const countIds = counts.rows.map((r) => r.id);
    const jv = await db.query(`SELECT id FROM journal_entries WHERE "refType" = 'stock' AND "refId" = $1`, [productId]);
    const jvIds = jv.rows.map((r) => r.id);
    await db.query(`DELETE FROM journal_lines WHERE "entryId" = ANY($1)`, [jvIds]);
    await db.query(`DELETE FROM journal_entries WHERE id = ANY($1)`, [jvIds]);
    await db.query(`DELETE FROM notifications WHERE title = $1`, [TAG]);
    await db.query(`DELETE FROM stock_count_items WHERE "countId" = ANY($1)`, [countIds]);
    await db.query(`DELETE FROM stock_counts WHERE id = ANY($1)`, [countIds]);
    await db.query(`DELETE FROM stock_movements WHERE "productId" = $1`, [productId]);
    await db.query(`DELETE FROM audit_logs WHERE "refId" = ANY($1) OR "userId" = ANY($2)`, [[productId, ...countIds], [whId, outsiderId]]);
    await db.query(`DELETE FROM products WHERE id = $1`, [productId]);
    await db.query(`DELETE FROM categories WHERE id = $1`, [categoryId]);
    await db.query(`DELETE FROM users WHERE id = ANY($1)`, [[whId, outsiderId]]);
  } finally {
    await db.end();
  }
});

describe("ສິດ", () => {
  it("ບໍ່ login → 401, ບໍ່ມີສິດ → 403", async () => {
    assert.equal((await api.call("GET", "/warehouse/stock")).status, 401);
    const cookie = await cookieFor(outsiderId);
    for (const p of ["/warehouse/stock", "/warehouse/counts", "/warehouse/picking", "/warehouse/low-stock"]) {
      assert.equal((await api.call("GET", p, { cookie })).status, 403, p);
    }
  });

  it("ສິດ EDIT: ອ່ານໄດ້ ແຕ່ປັບສະຕັອກ / ປິດ / ຍົກເລີກຮອບນັບບໍ່ໄດ້", async () => {
    assert.equal((await api.call("GET", "/warehouse/stock", { cookie: whCookie })).status, 200);
    assert.equal((await api.call("POST", "/warehouse/adjust", { cookie: whCookie, json: { productId, actualQty: 1 } })).status, 403);
    assert.equal((await api.call("POST", "/warehouse/counts/x/post", { cookie: whCookie })).status, 403);
    assert.equal((await api.call("POST", "/warehouse/counts/x/cancel", { cookie: whCookie })).status, 403);
  });
});

describe("ປັບສະຕັອກ", () => {
  it("ຂໍ້ມູນບໍ່ຄົບ → ປະຕິເສດ", async () => {
    assert.deepEqual(await api.json("POST", "/warehouse/adjust", { cookie: ownerCookie, json: { productId } }), { ok: false, error: "ຂໍ້ມູນບໍ່ຄົບຖ້ວນ" });
  });

  it("10 → 3: ການເຄື່ອນໄຫວ ADJUST −7, ບັນຊີສົມດຸນ, ແຈ້ງເຕືອນໃກ້ໝົດ", async () => {
    assert.deepEqual(await api.json("POST", "/warehouse/adjust", { cookie: ownerCookie, json: { productId, actualQty: 3, note: TAG } }), { ok: true });
    assert.equal(await stock(), 3);
    assert.equal(await num(`SELECT COALESCE(SUM("qtyBase"),0)::float AS v FROM stock_movements WHERE "productId" = $1 AND type = 'ADJUST'`, [productId]), -7);
    const jv = await db.query(
      `SELECT SUM(l.debit)::float AS dr, SUM(l.credit)::float AS cr FROM journal_lines l JOIN journal_entries e ON e.id = l."entryId" WHERE e."refType" = 'stock' AND e."refId" = $1`,
      [productId]
    );
    assert.ok(jv.rows[0].dr > 0);
    assert.equal(jv.rows[0].dr, jv.rows[0].cr);
    assert.equal(await num(`SELECT COUNT(*)::int AS v FROM notifications WHERE type = 'stock.low' AND title = $1`, [TAG]), await num(`SELECT COUNT(DISTINCT "userId")::int AS v FROM notifications WHERE type = 'stock.low' AND title = $1`, [TAG]));
    assert.ok((await num(`SELECT COUNT(*)::int AS v FROM notifications WHERE type = 'stock.low' AND title = $1`, [TAG])) > 0);
  });

  it("ໜ້າສະຕັອກບໍ່ສົ່ງຕົ້ນທຶນ; ສິນຄ້າໃກ້ໝົດສະແດງສິນຄ້ານີ້", async () => {
    const page = await api.json<{ products: Record<string, unknown>[]; movements: unknown[] }>("GET", "/warehouse/stock", { cookie: whCookie });
    const p = page.products.find((x) => x.id === productId)!;
    assert.ok(p);
    assert.equal("costPrice" in p, false);
    assert.equal(p.reserved, 0);
    const low = await api.json<{ id: string; stock: number; minStock: number }[]>("GET", "/warehouse/low-stock", { cookie: whCookie });
    assert.deepEqual(
      low.filter((r) => r.id === productId).map((r) => [r.stock, r.minStock]),
      [[3, 5]]
    );
  });
});

describe("ຮອບນັບສະຕັອກ", () => {
  it("ສິດ EDIT ເລີ່ມນັບໝວດດຽວ → snapshot ສະຕັອກ 3", async () => {
    const r = await api.json<{ ok: boolean; id?: string }>("POST", "/warehouse/counts", { cookie: whCookie, json: { categoryId, note: TAG } });
    assert.equal(r.ok, true);
    countId = r.id!;
    const c = await api.json<{ code: string; status: string; items: { id: string; productId: string; systemQty: string }[] }>("GET", `/warehouse/counts/${countId}`, { cookie: whCookie });
    assert.match(c.code, /^SC-/);
    assert.equal(c.status, "COUNTING");
    assert.deepEqual(c.items.map((i) => [i.productId, Number(i.systemQty)]), [[productId, 3]]);
    const list = await api.json<{ id: string; _count: { items: number } }[]>("GET", "/warehouse/counts", { cookie: whCookie });
    assert.equal(list.find((x) => x.id === countId)?._count.items, 1);
  });

  it("ໃບນັບທີ່ບໍ່ມີ → 404", async () => {
    assert.equal((await api.call("GET", "/warehouse/counts/nope", { cookie: whCookie })).status, 404);
  });

  it("ບັນທຶກຈຳນວນນັບ 8 → ປັບສະຕັອກ (MANAGE) → ສະຕັອກ 8, ປິດແລ້ວແກ້ບໍ່ໄດ້", async () => {
    const c = await api.json<{ items: { id: string }[] }>("GET", `/warehouse/counts/${countId}`, { cookie: whCookie });
    const entries = [{ itemId: c.items[0].id, countedQty: 8 }];
    assert.deepEqual(await api.json("POST", `/warehouse/counts/${countId}/save`, { cookie: whCookie, json: { entries } }), { ok: true });
    assert.deepEqual(await api.json("POST", `/warehouse/counts/${countId}/post`, { cookie: ownerCookie }), { ok: true, adjusted: 1 });
    assert.equal(await stock(), 8);
    const closed = { ok: false, error: "ຮອບນັບນີ້ປິດແລ້ວ" };
    assert.deepEqual(await api.json("POST", `/warehouse/counts/${countId}/save`, { cookie: whCookie, json: { entries } }), closed);
    assert.deepEqual(await api.json("POST", `/warehouse/counts/${countId}/post`, { cookie: ownerCookie }), closed);
    assert.deepEqual(await api.json("POST", `/warehouse/counts/${countId}/cancel`, { cookie: ownerCookie }), closed);
  });

  it("ຍົກເລີກຮອບນັບ → CANCELLED, ສະຕັອກບໍ່ປ່ຽນ", async () => {
    const r = await api.json<{ ok: boolean; id?: string }>("POST", "/warehouse/counts", { cookie: whCookie, json: { categoryId, note: TAG } });
    assert.deepEqual(await api.json("POST", `/warehouse/counts/${r.id}/cancel`, { cookie: ownerCookie }), { ok: true });
    assert.equal((await db.query(`SELECT status FROM stock_counts WHERE id = $1`, [r.id])).rows[0].status, "CANCELLED");
    assert.equal(await stock(), 8);
  });

  it("ໝວດທີ່ບໍ່ມີສິນຄ້າ → ບໍ່ມີສິນຄ້າໃຫ້ນັບ", async () => {
    assert.deepEqual(await api.json("POST", "/warehouse/counts", { cookie: whCookie, json: { categoryId: "nope", note: TAG } }), { ok: false, error: "ບໍ່ມີສິນຄ້າໃຫ້ນັບ" });
  });
});

describe("ໃບຈັດເຄື່ອງ", () => {
  it("ສົ່ງຄືນໃບສັ່ງຂາຍ + ບິນລໍຖ້າສົ່ງ", async () => {
    const r = await api.json<{ orders: unknown[]; pendingSales: unknown[] }>("GET", "/warehouse/picking", { cookie: whCookie });
    assert.ok(Array.isArray(r.orders) && Array.isArray(r.pendingSales));
  });
});
