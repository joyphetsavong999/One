// E2E ຂອງ api ແອັບຂໍ້ມູນຮ່ວມ: ຕົ້ນທຶນເຫັນສະເພາະ MANAGE, ລູກຄ້າ (EDIT), ສິນຄ້າ / ໝວດ / ຫົວໜ່ວຍ, ຕັ້ງຄ່າ + ອັບໂຫຼດ
import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { cookieFor, newDb, ownerOf, startApi, type Api } from "./helpers.mts";

const TAG = `E2EMS${Date.now()}`;
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");
const db = newDb();
let api: Api;
let ownerCookie = "";
const staffId = `e2e_${randomUUID()}`;
let staffCookie = "";
let categoryId = "";
let unitId = "";
/** ການຕັ້ງຄ່າເດີມ — ຄືນໃຫ້ໃນ after() */
let savedSettings: { key: string; value: string }[] = [];

async function setLevel(level: "VIEW" | "EDIT") {
  await db.query(`DELETE FROM user_app_access WHERE "userId" = $1`, [staffId]);
  await db.query(`INSERT INTO user_app_access (id, "userId", app, level) VALUES ($1, $2, 'master', $3)`, [`e2e_${randomUUID()}`, staffId, level]);
}

function fileForm(name: string, data: Buffer, type: string) {
  const form = new FormData();
  form.set("file", new Blob([data], { type }), name);
  return form;
}

before(async () => {
  await db.connect();
  savedSettings = (await db.query(`SELECT key, value FROM settings`)).rows;
  const owner = await ownerOf(db);
  ownerCookie = await cookieFor(owner.id, owner.tokenVersion);
  await db.query(
    `INSERT INTO users (id, username, "passwordHash", name, role, "isActive", "tokenVersion", "updatedAt") VALUES ($1, $1, 'x', 'E2E clerk', 'STAFF', true, 0, now())`,
    [staffId]
  );
  staffCookie = await cookieFor(staffId);
  api = await startApi(4104);
});

after(async () => {
  api?.stop();
  // ປິດ connection ສະເໝີ — ຖ້າລ້າງຂໍ້ມູນລົ້ມ ໃຫ້ເຫັນ error ແທນທີ່ຈະຄ້າງ
  try {
    // ຄືນການຕັ້ງຄ່າເດີມ ທີລະ key ໃນ transaction (ບໍ່ລຶບທັງຕາຕະລາງ):
    // key ທີ່ມີກ່ອນ test → ຄ່າເດີມ, key ທີ່ test ສ້າງໃໝ່ → ລຶບ
    const before = new Map(savedSettings.map((x) => [x.key, x.value]));
    const now = (await db.query(`SELECT key FROM settings`)).rows.map((r) => r.key as string);
    await db.query("BEGIN");
    try {
      for (const key of new Set([...before.keys(), ...now])) {
        if (before.has(key)) {
          await db.query(
            `INSERT INTO settings (key, value, "updatedAt") VALUES ($1, $2, now()) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`,
            [key, before.get(key)]
          );
        } else {
          await db.query(`DELETE FROM settings WHERE key = $1`, [key]);
        }
      }
      await db.query("COMMIT");
    } catch (e) {
      await db.query("ROLLBACK");
      throw e;
    }
    const products = await db.query(`SELECT id FROM products WHERE sku LIKE $1`, [`${TAG}%`]);
    await db.query(`DELETE FROM audit_logs WHERE "refId" = ANY($1) OR "userId" = $2 OR (action = 'settings.update' AND detail::text LIKE $3)`, [
      products.rows.map((r) => r.id),
      staffId,
      `%${TAG}%`,
    ]);
    await db.query(`DELETE FROM product_units WHERE "productId" = ANY($1)`, [products.rows.map((r) => r.id)]);
    await db.query(`DELETE FROM products WHERE id = ANY($1)`, [products.rows.map((r) => r.id)]);
    await db.query(`DELETE FROM categories WHERE name LIKE $1`, [`${TAG}%`]);
    await db.query(`DELETE FROM units WHERE name LIKE $1`, [`${TAG}%`]);
    await db.query(`DELETE FROM customers WHERE name LIKE $1`, [`${TAG}%`]);
    await db.query(`DELETE FROM users WHERE id = $1`, [staffId]);
  } finally {
    await db.end();
  }
});

describe("ສິນຄ້າ / ໝວດ / ຫົວໜ່ວຍ", () => {
  it("ໝວດ + ຫົວໜ່ວຍ (ຊື່ຊ້ຳບໍ່ໄດ້)", async () => {
    assert.deepEqual(await api.json("PUT", "/master/categories", { cookie: ownerCookie, json: { name: TAG } }), { ok: true });
    assert.deepEqual(await api.json("PUT", "/master/categories", { cookie: ownerCookie, json: { name: TAG } }), { ok: false, error: "ຊື່ນີ້ມີຢູ່ແລ້ວ" });
    assert.deepEqual(await api.json("PUT", "/master/units", { cookie: ownerCookie, json: { name: TAG } }), { ok: true });
    const page = await api.json<{ categories: { id: string; name: string }[]; units: { id: string; name: string }[] }>("GET", "/master/products", { cookie: ownerCookie });
    categoryId = page.categories.find((c) => c.name === TAG)!.id;
    unitId = page.units.find((u) => u.name === TAG)!.id;
  });

  it("ສ້າງສິນຄ້າ; SKU ຊ້ຳ / ຫົວໜ່ວຍຊ້ຳ ບໍ່ໄດ້; ຕົ້ນທຶນເຫັນສະເພາະ MANAGE", async () => {
    const product = { sku: TAG, name: `${TAG} steel`, categoryId, baseUnitId: unitId, costPrice: 6000, sellPrice: 10000, units: [] };
    assert.deepEqual(await api.json("PUT", "/master/products", { cookie: ownerCookie, json: product }), { ok: true });
    assert.deepEqual(await api.json("PUT", "/master/products", { cookie: ownerCookie, json: product }), { ok: false, error: "ລະຫັດສິນຄ້າ ຫຼື ບາໂຄດຊ້ຳ" });
    assert.deepEqual(
      await api.json("PUT", "/master/products", { cookie: ownerCookie, json: { ...product, sku: `${TAG}-2`, units: [{ unitId, factor: 10, sellPrice: 1 }] } }),
      { ok: false, error: "ຫົວໜ່ວຍຂາຍຊ້ຳກັນ" }
    );
    const asOwner = await api.json<{ products: { sku: string; costPrice: string }[] }>("GET", "/master/products", { cookie: ownerCookie });
    assert.equal(Number(asOwner.products.find((p) => p.sku === TAG)!.costPrice), 6000);
    await setLevel("VIEW");
    const asViewer = await api.json<{ products: { sku: string; costPrice: string }[] }>("GET", "/master/products", { cookie: staffCookie });
    assert.ok(asViewer.products.every((p) => Number(p.costPrice) === 0));
    assert.equal((await api.call("PUT", "/master/products", { cookie: staffCookie, json: product })).status, 403);
  });

  it("ລຶບໝວດທີ່ມີສິນຄ້າບໍ່ໄດ້; ລຶບສິນຄ້າ (ບໍ່ມີປະຫວັດສະຕັອກ → ລຶບແທ້)", async () => {
    assert.deepEqual(await api.json("DELETE", `/master/categories/${categoryId}`, { cookie: ownerCookie }), { ok: false, error: "ລຶບບໍ່ໄດ້ — ມີສິນຄ້າໃນໝວດນີ້" });
    const id = (await db.query(`SELECT id FROM products WHERE sku = $1`, [TAG])).rows[0].id;
    assert.deepEqual(await api.json("DELETE", `/master/products/${id}`, { cookie: ownerCookie }), { ok: true });
    assert.equal((await db.query(`SELECT COUNT(*)::int AS n FROM products WHERE id = $1`, [id])).rows[0].n, 0);
    assert.deepEqual(await api.json("DELETE", `/master/categories/${categoryId}`, { cookie: ownerCookie }), { ok: true });
    assert.deepEqual(await api.json("DELETE", `/master/units/${unitId}`, { cookie: ownerCookie }), { ok: true });
  });
});

describe("ລູກຄ້າ", () => {
  it("EDIT ບັນທຶກໄດ້, ລຶບຕ້ອງ MANAGE", async () => {
    await setLevel("EDIT");
    assert.deepEqual(await api.json("PUT", "/master/customers", { cookie: staffCookie, json: { name: TAG, creditLimit: 500000 } }), { ok: true });
    const c = (await api.json<{ id: string; name: string; creditLimit: string }[]>("GET", "/master/customers", { cookie: staffCookie })).find((x) => x.name === TAG)!;
    assert.equal(Number(c.creditLimit), 500000);
    assert.equal((await api.call("DELETE", `/master/customers/${c.id}`, { cookie: staffCookie })).status, 403);
    assert.deepEqual(await api.json("DELETE", `/master/customers/${c.id}`, { cookie: ownerCookie }), { ok: true });
  });
});

describe("ຕັ້ງຄ່າຮ້ານ", () => {
  it("ຕັ້ງຄ່າຕ້ອງ MANAGE; ບັນທຶກແລ້ວ audit ເກັບສະເພາະຄ່າທີ່ປ່ຽນ", async () => {
    assert.equal((await api.call("GET", "/master/settings", { cookie: staffCookie })).status, 403);
    const { settings } = await api.json<{ settings: Record<string, string> }>("GET", "/master/settings", { cookie: ownerCookie });
    const input = { ...settings, shop_name: settings.shop_name || "E2E shop", doc_remark: TAG };
    delete (input as Record<string, unknown>).shop_logo;
    delete (input as Record<string, unknown>).payment_qr;
    delete (input as Record<string, unknown>).doc_font_custom_name;
    assert.deepEqual(await api.json("PUT", "/master/settings", { cookie: ownerCookie, json: input }), { ok: true });
    const after = await api.json<{ settings: Record<string, string> }>("GET", "/master/settings", { cookie: ownerCookie });
    assert.equal(after.settings.doc_remark, TAG);
    const log = await db.query(`SELECT detail FROM audit_logs WHERE action = 'settings.update' ORDER BY "createdAt" DESC LIMIT 1`);
    assert.equal(log.rows[0].detail.doc_remark.to, TAG);
  });

  it("ອັບໂຫຼດໂລໂກ້ (ຮູບ ≤ 500KB) → hasLogo; ລຶບ → ບໍ່ມີ; ໄຟລ໌ຜິດ / ໃຫຍ່ເກີນ ຖືກປະຕິເສດ", async () => {
    assert.deepEqual(await api.json("POST", "/master/settings/logo", { cookie: ownerCookie, json: undefined }), { ok: false, error: "ກະລຸນາເລືອກໄຟລ໌ຮູບ" });
    const bad = await api.call("POST", "/master/settings/logo", { cookie: ownerCookie, form: fileForm("x.txt", Buffer.from("hi"), "text/plain") });
    assert.deepEqual(await bad.json(), { ok: false, error: "ຮອງຮັບສະເພາະໄຟລ໌ຮູບ" });
    const big = await api.call("POST", "/master/settings/logo", { cookie: ownerCookie, form: fileForm("big.png", Buffer.alloc(600 * 1024), "image/png") });
    assert.equal(big.status, 413);
    const ok = await api.call("POST", "/master/settings/logo", { cookie: ownerCookie, form: fileForm("logo.png", PNG, "image/png") });
    assert.deepEqual(await ok.json(), { ok: true });
    assert.equal((await api.json<{ hasLogo: boolean }>("GET", "/master/settings", { cookie: ownerCookie })).hasLogo, true);
    const stored = await db.query(`SELECT value FROM settings WHERE key = 'shop_logo'`);
    assert.equal(stored.rows[0].value, `data:image/png;base64,${PNG.toString("base64")}`);
    assert.deepEqual(await api.json("DELETE", "/master/settings/logo", { cookie: ownerCookie }), { ok: true });
    assert.equal((await api.json<{ hasLogo: boolean }>("GET", "/master/settings", { cookie: ownerCookie })).hasLogo, false);
  });

  it("ຟອນ: ຮັບສະເພາະ .ttf .otf .woff .woff2", async () => {
    const r = await api.call("POST", "/master/settings/font", { cookie: ownerCookie, form: fileForm("font.exe", Buffer.from("x"), "application/octet-stream") });
    assert.deepEqual(await r.json(), { ok: false, error: "ຮອງຮັບສະເພາະ .ttf .otf .woff .woff2" });
  });
});
