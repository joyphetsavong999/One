// E2E ຂອງ api ແອັບຈັດຊື້: ສິດ (ສາງ ຫຼື ຈັດຊື້), PO → ອະນຸມັດ → ຮັບເຄື່ອງເປັນງວດ (ສະຕັອກ + ຕົ້ນທຶນສະເລ່ຍ + ບັນຊີ),
// ໃບຂໍຊື້ → PO, ໄຟລ໌ແນບ, ຜູ້ສະໜອງ
import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { cookieFor, newDb, ownerOf, startApi, type Api } from "./helpers.mts";

const TAG = `E2EPU${Date.now()}`;
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");
const db = newDb();
let api: Api;
let ownerCookie = "";
const whId = `e2e_${randomUUID()}`; // ສິດ ສາງ EDIT ເທົ່ານັ້ນ
const outsiderId = `e2e_${randomUUID()}`;
let whCookie = "";
const supplierId = `e2e_${randomUUID()}`;
const productId = `e2e_${randomUUID()}`;
const boxUnitId = `e2e_${randomUUID()}`;
let categoryId = "";
let baseUnitId = "";
let poId = "";
let poCode = "";
let itemId = "";
let requestId = "";

const num = async (sql: string, p: unknown[]) => Number((await db.query(sql, p)).rows[0].v);
const stock = () => num(`SELECT "stockQty"::float AS v FROM products WHERE id = $1`, [productId]);
const cost = () => num(`SELECT "costPrice"::float AS v FROM products WHERE id = $1`, [productId]);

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
  categoryId = (await db.query(`SELECT id FROM categories LIMIT 1`)).rows[0].id;
  baseUnitId = (await db.query(`SELECT id FROM units LIMIT 1`)).rows[0].id;
  await db.query(`INSERT INTO units (id, name) VALUES ($1, $2)`, [boxUnitId, `${TAG}-box`]);
  await db.query(`INSERT INTO suppliers (id, name) VALUES ($1, $2)`, [supplierId, TAG]);
  // ສະຕັອກເລີ່ມຕົ້ນ 10 ຕົ້ນທຶນ 1000 → ຕົ້ນທຶນສະເລ່ຍຫຼັງຮັບຕ້ອງຄິດຖ່ວງນ້ຳໜັກ
  await db.query(
    `INSERT INTO products (id, sku, name, "categoryId", "baseUnitId", "costPrice", "sellPrice", "stockQty", "minStock", "updatedAt") VALUES ($1, $2, $2, $3, $4, 1000, 2000, 10, 0, now())`,
    [productId, TAG, categoryId, baseUnitId]
  );
  // 1 ກ່ອງ = 10 ຫົວໜ່ວຍຖານ
  await db.query(`INSERT INTO product_units (id, "productId", "unitId", factor, "sellPrice") VALUES ($1, $2, $3, 10, 20000)`, [`e2e_${randomUUID()}`, productId, boxUnitId]);
  api = await startApi(4105);
});

after(async () => {
  api?.stop();
  try {
    const pos = await db.query(`SELECT id, code FROM purchases WHERE "supplierId" = $1`, [supplierId]);
    const poIds = pos.rows.map((r) => r.id);
    const jv = await db.query(`SELECT id FROM journal_entries WHERE "refType" = 'purchase' AND "refId" = ANY($1)`, [poIds]);
    const jvIds = jv.rows.map((r) => r.id);
    await db.query(`DELETE FROM journal_lines WHERE "entryId" = ANY($1)`, [jvIds]);
    await db.query(`DELETE FROM journal_entries WHERE id = ANY($1)`, [jvIds]);
    const prs = await db.query(`SELECT id, code FROM purchase_requests WHERE note = $1`, [TAG]);
    await db.query(`DELETE FROM notifications WHERE title = ANY($1)`, [[...pos.rows.map((r) => r.code), ...prs.rows.map((r) => r.code)]]);
    await db.query(`DELETE FROM supplier_prices WHERE "supplierId" = $1`, [supplierId]);
    await db.query(`DELETE FROM purchase_attachments WHERE "purchaseId" = ANY($1)`, [poIds]);
    await db.query(`DELETE FROM purchase_items WHERE "purchaseId" = ANY($1)`, [poIds]);
    await db.query(`DELETE FROM purchases WHERE id = ANY($1)`, [poIds]);
    await db.query(`DELETE FROM purchase_request_items WHERE "requestId" = ANY($1)`, [prs.rows.map((r) => r.id)]);
    await db.query(`DELETE FROM purchase_requests WHERE id = ANY($1)`, [prs.rows.map((r) => r.id)]);
    await db.query(`DELETE FROM stock_movements WHERE "productId" = $1`, [productId]);
    await db.query(`DELETE FROM audit_logs WHERE "refId" = ANY($1) OR "userId" = ANY($2)`, [[...poIds, ...prs.rows.map((r) => r.id)], [whId, outsiderId]]);
    await db.query(`DELETE FROM product_units WHERE "productId" = $1`, [productId]);
    await db.query(`DELETE FROM products WHERE id = $1`, [productId]);
    await db.query(`DELETE FROM units WHERE id = $1`, [boxUnitId]);
    await db.query(`DELETE FROM suppliers WHERE id = $1`, [supplierId]);
    await db.query(`DELETE FROM users WHERE id = ANY($1)`, [[whId, outsiderId]]);
  } finally {
    await db.end();
  }
});

describe("ສິດ", () => {
  it("ບໍ່ມີສິດ → 403", async () => {
    const cookie = await cookieFor(outsiderId);
    assert.equal((await api.call("GET", "/purchasing/purchases", { cookie })).status, 403);
    assert.equal((await api.call("GET", "/purchasing/to-receive", { cookie })).status, 403);
  });

  it("ສິດສາງ EDIT: ເບິ່ງ PO ທີ່ລໍຖ້າຮັບ + ຂໍຊື້ ໄດ້, ແຕ່ເຂົ້າໜ້າ / ສ້າງ / ອະນຸມັດ PO ບໍ່ໄດ້", async () => {
    assert.equal((await api.call("GET", "/purchasing/to-receive", { cookie: whCookie })).status, 200);
    assert.equal((await api.call("GET", "/purchasing/purchases", { cookie: whCookie })).status, 403);
    assert.equal((await api.call("POST", "/purchasing/purchases", { cookie: whCookie, json: {} })).status, 403);
    assert.equal((await api.call("POST", "/purchasing/purchases/x/approve", { cookie: whCookie })).status, 403);
  });
});

describe("PO → ອະນຸມັດ → ຮັບເຄື່ອງ", () => {
  it("ສ້າງ PO (ຫົວໜ່ວຍ ກ່ອງ) → ລໍຖ້າອະນຸມັດ; ຍັງຮັບບໍ່ໄດ້", async () => {
    const bad = await api.json("POST", "/purchasing/purchases", { cookie: ownerCookie, json: { supplierId } });
    assert.equal(bad.ok, false);
    // 3 ກ່ອງ = 30 ຫົວໜ່ວຍຖານ, 50,000/ກ່ອງ
    const ok = await api.json("POST", "/purchasing/purchases", {
      cookie: ownerCookie,
      json: { supplierId, note: TAG, items: [{ productId, unitId: boxUnitId, qty: 3, unitCost: 50000 }] },
    });
    assert.deepEqual(ok, { ok: true });
    const page = await api.json<{ purchases: { id: string; code: string; status: string; totalCost: string; items: { id: string; qtyBase: string }[] }[] }>("GET", "/purchasing/purchases", { cookie: ownerCookie });
    const po = page.purchases.find((p) => p.items.some((i) => Number(i.qtyBase) === 30) && p.status === "PENDING_APPROVAL" && Number(p.totalCost) === 150000)!;
    assert.ok(po);
    poId = po.id;
    poCode = po.code;
    itemId = po.items[0].id;
    assert.match(poCode, /^PO-/);
    assert.deepEqual(await api.json("POST", `/purchasing/purchases/${poId}/receive`, { cookie: ownerCookie, json: { lines: [{ itemId, qty: 1 }] } }), {
      ok: false,
      error: "ໃບນີ້ຍັງບໍ່ໄດ້ອະນຸມັດ ຫຼືຮັບຄົບແລ້ວ",
    });
  });

  it("ອະນຸມັດ (MANAGE) → ແຈ້ງເຕືອນສາງ; ຢູ່ໃນລາຍການລໍຖ້າຮັບ", async () => {
    assert.deepEqual(await api.json("POST", `/purchasing/purchases/${poId}/approve`, { cookie: ownerCookie }), { ok: true });
    assert.deepEqual(await api.json("POST", `/purchasing/purchases/${poId}/approve`, { cookie: ownerCookie }), { ok: false, error: "ໃບນີ້ບໍ່ໄດ້ລໍຖ້າອະນຸມັດ" });
    const n = await db.query(`SELECT COUNT(*)::int AS n FROM notifications WHERE title = $1 AND type = 'po.toReceive' AND "userId" = $2`, [poCode, whId]);
    assert.equal(n.rows[0].n, 1);
    const list = await api.json<{ code: string }[]>("GET", "/purchasing/to-receive", { cookie: whCookie });
    assert.ok(list.some((p) => p.code === poCode));
  });

  it("ຮັບເຄື່ອງງວດທີ 1 (1 ກ່ອງ = 10): ສະຕັອກ 20, ຕົ້ນທຶນສະເລ່ຍ, ສະຖານະ PARTIAL, ບັນຊີ Dr = Cr", async () => {
    assert.equal(await stock(), 10);
    assert.equal(await cost(), 1000);
    // ສາງ EDIT ຮັບໄດ້
    assert.deepEqual(await api.json("POST", `/purchasing/purchases/${poId}/receive`, { cookie: whCookie, json: { lines: [{ itemId, qty: 1 }] } }), { ok: true });
    assert.equal(await stock(), 20);
    // (10×1000 + 50000) / (10 + 10) = 3000
    assert.equal(await cost(), 3000);
    assert.equal((await db.query(`SELECT status FROM purchases WHERE id = $1`, [poId])).rows[0].status, "PARTIAL");
    const mv = await db.query(`SELECT type, "qtyBase"::float AS q, balance::float AS b FROM stock_movements WHERE "productId" = $1`, [productId]);
    assert.deepEqual(mv.rows, [{ type: "PURCHASE", q: 10, b: 20 }]);
    const sp = await db.query(`SELECT "unitCost"::float AS c FROM supplier_prices WHERE "purchaseId" = $1`, [poId]);
    assert.deepEqual(sp.rows, [{ c: 5000 }]); // ຕໍ່ຫົວໜ່ວຍຖານ
    const je = await db.query(
      `SELECT a.code, SUM(l.debit - l.credit)::float AS net FROM journal_entries e JOIN journal_lines l ON l."entryId" = e.id JOIN accounts a ON a.id = l."accountId"
       WHERE e."refType" = 'purchase' AND e."refId" = $1 GROUP BY a.code ORDER BY a.code`,
      [poId]
    );
    assert.deepEqual(je.rows, [{ code: "1301", net: 50000 }, { code: "2101", net: -50000 }]);
  });

  it("ຮັບເກີນທີ່ເຫຼືອບໍ່ໄດ້ (ບໍ່ມີຫຍັງປ່ຽນ); ຮັບ 0 ບໍ່ໄດ້", async () => {
    assert.deepEqual(await api.json("POST", `/purchasing/purchases/${poId}/receive`, { cookie: ownerCookie, json: { lines: [{ itemId, qty: 5 }] } }), {
      ok: false,
      error: "ຈຳນວນເກີນທີ່ຍັງເຫຼືອໃນ PO",
    });
    assert.deepEqual(await api.json("POST", `/purchasing/purchases/${poId}/receive`, { cookie: ownerCookie, json: { lines: [{ itemId, qty: 0 }] } }), {
      ok: false,
      error: "ກະລຸນາໃສ່ຈຳນວນຢ່າງໜ້ອຍ 1 ລາຍການ",
    });
    assert.equal(await stock(), 20);
    assert.equal(await cost(), 3000);
  });

  it("ຮັບສ່ວນທີ່ເຫຼືອ → RECEIVED; ຍົກເລີກບໍ່ໄດ້ແລ້ວ", async () => {
    assert.deepEqual(await api.json("POST", `/purchasing/purchases/${poId}/receive`, { cookie: ownerCookie, json: { lines: [{ itemId, qty: 2 }], supplierInvoiceNo: TAG } }), { ok: true });
    assert.equal(await stock(), 40);
    // (20×3000 + 100000) / (20 + 20) = 4000
    assert.equal(await cost(), 4000);
    const po = (await db.query(`SELECT status, "supplierInvoiceNo", "receivedAt" FROM purchases WHERE id = $1`, [poId])).rows[0];
    assert.equal(po.status, "RECEIVED");
    assert.equal(po.supplierInvoiceNo, TAG);
    assert.ok(po.receivedAt);
    assert.deepEqual(await api.json("POST", `/purchasing/purchases/${poId}/cancel`, { cookie: ownerCookie }), { ok: false, error: "ຍົກເລີກໄດ້ສະເພາະໃບທີ່ຍັງບໍ່ໄດ້ຮັບເຄື່ອງ" });
    const total = await num(
      `SELECT COALESCE(SUM(l.debit - l.credit),0)::float AS v FROM journal_entries e JOIN journal_lines l ON l."entryId" = e.id JOIN accounts a ON a.id = l."accountId" WHERE e."refType" = 'purchase' AND e."refId" = $1 AND a.code = '1301'`,
      [poId]
    );
    assert.equal(total, 150000);
  });

  it("ແນບໃບບິນ (ຮູບ ≤ 2MB, ບໍ່ແມ່ນຮູບ/PDF ຖືກປະຕິເສດ, ໃຫຍ່ເກີນ 413) ແລະເປີດເບິ່ງໄດ້", async () => {
    const form = (name: string, data: Buffer, type: string) => {
      const f = new FormData();
      f.set("file", new Blob([data], { type }), name);
      return f;
    };
    const bad = await api.call("POST", `/purchasing/purchases/${poId}/attachments`, { cookie: ownerCookie, form: form("a.txt", Buffer.from("x"), "text/plain") });
    assert.deepEqual(await bad.json(), { ok: false, error: "ຮັບສະເພາະຮູບ (JPG/PNG/WebP) ຫຼື PDF" });
    assert.equal((await api.call("POST", `/purchasing/purchases/${poId}/attachments`, { cookie: ownerCookie, form: form("big.png", Buffer.alloc(3 * 1024 * 1024), "image/png") })).status, 413);
    const ok = await api.call("POST", `/purchasing/purchases/${poId}/attachments`, { cookie: ownerCookie, form: form("bill.png", PNG, "image/png") });
    assert.deepEqual(await ok.json(), { ok: true });
    const page = await api.json<{ purchases: { id: string; attachments: { id: string }[] }[] }>("GET", "/purchasing/purchases", { cookie: ownerCookie });
    const att = page.purchases.find((p) => p.id === poId)!.attachments;
    assert.equal(att.length, 1);
    const img = await api.call("GET", `/purchasing/attachments/${att[0].id}`, { cookie: ownerCookie });
    assert.equal(img.status, 200);
    assert.equal(img.headers.get("content-type"), "image/png");
    assert.equal(Buffer.from(await img.arrayBuffer()).length, PNG.length);
    assert.equal((await api.call("GET", `/purchasing/attachments/${att[0].id}`, { cookie: whCookie })).status, 403);
    assert.deepEqual(await api.json("DELETE", `/purchasing/attachments/${att[0].id}`, { cookie: ownerCookie }), { ok: true });
  });
});

describe("ໃບຂໍຊື້", () => {
  it("ສາງຂໍຊື້ → ແຈ້ງເຕືອນຈັດຊື້; ຈັດຊື້ສ້າງ PO ຈາກໃບຂໍ; ໃບດຽວສ້າງ PO ຊ້ຳບໍ່ໄດ້", async () => {
    const r = await api.json<{ ok: boolean; code: string }>("POST", "/purchasing/requests", { cookie: whCookie, json: { note: TAG, items: [{ productId, qtyBase: 25 }] } });
    assert.equal(r.ok, true);
    assert.match(r.code, /^PR-/);
    requestId = (await db.query(`SELECT id FROM purchase_requests WHERE code = $1`, [r.code])).rows[0].id;
    const page = await api.json<{ requests: { id: string; status: string }[]; suppliers: { id: string }[]; lastPrice: Record<string, { unitCost: number }> }>("GET", "/purchasing/requests", { cookie: ownerCookie });
    assert.equal(page.requests.find((x) => x.id === requestId)?.status, "OPEN");
    assert.ok(page.suppliers.some((s) => s.id === supplierId));
    assert.equal(page.lastPrice[productId].unitCost, 5000); // ຈາກການຮັບເຄື່ອງຄັ້ງກ່ອນ
    assert.equal((await api.call("POST", `/purchasing/requests/${requestId}/purchase`, { cookie: whCookie, json: {} })).status, 403);
    const po = await api.json<{ ok: boolean; code: string }>("POST", `/purchasing/requests/${requestId}/purchase`, {
      cookie: ownerCookie,
      json: { supplierId, items: [{ productId, qty: 25, unitCost: 4500 }] },
    });
    assert.equal(po.ok, true);
    assert.deepEqual(await api.json("POST", `/purchasing/requests/${requestId}/purchase`, { cookie: ownerCookie, json: { supplierId, items: [{ productId, qty: 1, unitCost: 1 }] } }), {
      ok: false,
      error: "ໃບຂໍຊື້ນີ້ດຳເນີນການແລ້ວ",
    });
    assert.equal((await db.query(`SELECT status FROM purchase_requests WHERE id = $1`, [requestId])).rows[0].status, "ORDERED");
    // PO ທີ່ຍັງບໍ່ຮັບ ນັບເປັນ "ກຳລັງສັ່ງ" — ຍົກເລີກໄດ້ (ຍັງບໍ່ໄດ້ຮັບເຄື່ອງ)
    const id = (await db.query(`SELECT id FROM purchases WHERE code = $1`, [po.code])).rows[0].id;
    assert.deepEqual(await api.json("POST", `/purchasing/purchases/${id}/cancel`, { cookie: ownerCookie }), { ok: true });
  });

  it("ປະຕິເສດໃບຂໍຊື້ (MANAGE)", async () => {
    const r = await api.json<{ code: string }>("POST", "/purchasing/requests", { cookie: ownerCookie, json: { note: TAG, items: [{ productId, qtyBase: 1 }] } });
    const id = (await db.query(`SELECT id FROM purchase_requests WHERE code = $1`, [r.code])).rows[0].id;
    assert.equal((await api.call("POST", `/purchasing/requests/${id}/reject`, { cookie: whCookie })).status, 403);
    assert.deepEqual(await api.json("POST", `/purchasing/requests/${id}/reject`, { cookie: ownerCookie }), { ok: true });
    assert.deepEqual(await api.json("POST", `/purchasing/requests/${id}/reject`, { cookie: ownerCookie }), { ok: false, error: "ໃບຂໍຊື້ນີ້ດຳເນີນການແລ້ວ" });
  });
});

describe("ຜູ້ສະໜອງ + ລາຄາ", () => {
  it("ປຽບທຽບລາຄາ ມີສິນຄ້າທີ່ຮັບແລ້ວ", async () => {
    const rows = await api.json<{ productId: string; suppliers: { supplier: string; unitCost: number }[] }[]>("GET", "/purchasing/prices", { cookie: ownerCookie });
    const r = rows.find((x) => x.productId === productId)!;
    assert.equal(r.suppliers[0].supplier, TAG);
    assert.equal(r.suppliers[0].unitCost, 5000);
  });

  it("ແນະນຳສັ່ງຊື້: ສິນຄ້າຕ່ຳກວ່າຈຸດສັ່ງຊື້", async () => {
    await db.query(`UPDATE products SET "minStock" = 100 WHERE id = $1`, [productId]);
    const page = await api.json<{ rows: { id: string; suggested: number; stock: number }[] }>("GET", "/purchasing/reorder", { cookie: ownerCookie });
    const r = page.rows.find((x) => x.id === productId)!;
    assert.equal(r.stock, 40);
    assert.equal(r.suggested, 160); // 2×100 − (40 + 0 ກຳລັງສັ່ງ)
  });

  it("ຜູ້ສະໜອງ: ສ້າງ/ແກ້ໄຂ (EDIT); ມີ PO ແລ້ວ → ລຶບແທ້ບໍ່ໄດ້ (ປິດໃຊ້ງານ)", async () => {
    assert.deepEqual(await api.json("PUT", "/purchasing/suppliers", { cookie: ownerCookie, json: { id: supplierId, name: TAG, phone: "020" } }), { ok: true });
    assert.equal((await api.json<{ id: string; phone: string }[]>("GET", "/purchasing/suppliers", { cookie: ownerCookie })).find((s) => s.id === supplierId)?.phone, "020");
    assert.deepEqual(await api.json("DELETE", `/purchasing/suppliers/${supplierId}`, { cookie: ownerCookie }), { ok: true });
    assert.equal((await db.query(`SELECT "isActive" FROM suppliers WHERE id = $1`, [supplierId])).rows[0].isActive, false);
  });
});
