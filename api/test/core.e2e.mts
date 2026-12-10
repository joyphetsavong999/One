// E2E ຂອງ api ສ່ວນກາງ: login (ກວດລະຫັດຜ່ານ, ບັນທຶກ, ລັອກ, ແຈ້ງເຕືອນ), /auth/me (cookie / Bearer, tokenVersion),
// ຂໍ້ມູນຮ້ານ (public / login), ແຈ້ງເຕືອນ (ສະເພາະຂອງຕົນເອງ), ແອັບຜູ້ບໍລິຫານ (ສິດ + ຕົວເລກເງິນ), ຕົວເລກ launcher
import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import bcrypt from "bcryptjs";
import { COOKIE, cookieFor, newDb, ownerOf, startApi, type Api } from "./helpers.mts";
import { encode } from "@auth/core/jwt";

const TAG = `e2eco${Date.now()}`; // ໃຊ້ເປັນ username (ຕົວພິມນ້ອຍ) ດ້ວຍ
const PASSWORD = `pw-${TAG}`;
const db = newDb();
let api: Api;
let ownerCookie = "";
const userId = `e2e_${randomUUID()}`; // exec VIEW + retail VIEW, login ໄດ້
const otherId = `e2e_${randomUUID()}`;
let userCookie = "";
const noteIds: string[] = [];

before(async () => {
  await db.connect();
  const owner = await ownerOf(db);
  ownerCookie = await cookieFor(owner.id, owner.tokenVersion);
  const hash = await bcrypt.hash(PASSWORD, 4);
  await db.query(
    `INSERT INTO users (id, username, "passwordHash", name, role, "isActive", "tokenVersion", "updatedAt") VALUES ($1, $2, $3, 'E2E core', 'STAFF', true, 0, now())`,
    [userId, TAG, hash]
  );
  await db.query(
    `INSERT INTO users (id, username, "passwordHash", name, role, "isActive", "tokenVersion", "updatedAt") VALUES ($1, $1, 'x', 'E2E other', 'STAFF', true, 0, now())`,
    [otherId]
  );
  for (const app of ["exec", "retail"]) {
    await db.query(`INSERT INTO user_app_access (id, "userId", app, level) VALUES ($1, $2, $3, 'VIEW')`, [`e2e_${randomUUID()}`, userId, app]);
  }
  userCookie = await cookieFor(userId);
  // ແຈ້ງເຕືອນ: 2 ຂອງຜູ້ໃຊ້ test (retail), 1 ຂອງຄົນອື່ນ
  for (const uid of [userId, userId, otherId]) {
    const id = `e2e_${randomUUID()}`;
    noteIds.push(id);
    await db.query(`INSERT INTO notifications (id, "userId", app, type, title) VALUES ($1, $2, 'retail', 'shift.diff', $3)`, [id, uid, TAG]);
  }
  api = await startApi(4109);
});

after(async () => {
  api?.stop();
  try {
    await db.query(`DELETE FROM notifications WHERE title = ANY($1) OR id = ANY($2)`, [[TAG, TAG.toUpperCase()], noteIds]);
    await db.query(`DELETE FROM login_logs WHERE "codeTried" = ANY($1) OR "userId" = $2`, [[TAG, TAG.toUpperCase()], userId]);
    await db.query(`DELETE FROM users WHERE id = ANY($1)`, [[userId, otherId]]);
  } finally {
    await db.end();
  }
});

describe("login", () => {
  it("ລະຫັດຖືກ → ຂໍ້ມູນຜູ້ໃຊ້ (ບໍ່ມີ passwordHash) + ບັນທຶກ LoginLog ສຳເລັດ", async () => {
    const r = await api.json<{ ok: boolean; user?: Record<string, unknown> }>("POST", "/auth/login", {
      json: { login: TAG, password: PASSWORD, ip: "10.0.0.9", userAgent: "e2e" },
    });
    assert.equal(r.ok, true);
    assert.equal(r.user!.id, userId);
    assert.equal(r.user!.tokenVersion, 0);
    assert.equal("passwordHash" in r.user!, false);
    assert.equal((r.user!.access as { apps: Record<string, string> }).apps.exec, "VIEW");
    const log = await db.query(`SELECT success, ip, "userAgent" FROM login_logs WHERE "userId" = $1`, [userId]);
    assert.deepEqual(log.rows, [{ success: true, ip: "10.0.0.9", userAgent: "e2e" }]);
  });

  it("ລະຫັດຜິດ / ຂໍ້ມູນບໍ່ຄົບ → ok:false", async () => {
    assert.deepEqual(await api.json("POST", "/auth/login", { json: { login: TAG, password: "wrong" } }), { ok: false });
    assert.deepEqual(await api.json("POST", "/auth/login", { json: { login: TAG } }), { ok: false });
  });

  it("ຜິດຄົບ 5 ຄັ້ງ → ແຈ້ງເຕືອນຜູ້ດູແລ; ຄົບ 8 ຄັ້ງ → ລັອກ (ລະຫັດຖືກກໍເຂົ້າບໍ່ໄດ້)", async () => {
    // ຜິດແລ້ວ 1 ຄັ້ງຈາກ test ກ່ອນ — ໃຊ້ຕົວພິມໃຫຍ່ (key ຂອງການລັອກເປັນຕົວພິມນ້ອຍ, LoginLog ເກັບຕາມທີ່ພິມ)
    for (let i = 0; i < 7; i++) await api.json("POST", "/auth/login", { json: { login: TAG.toUpperCase(), password: "wrong" } });
    assert.deepEqual(await api.json("POST", "/auth/login", { json: { login: TAG, password: PASSWORD } }), { ok: false });
    const alerts = await db.query(`SELECT COUNT(*)::int AS n FROM notifications WHERE type = 'login.failed' AND title = $1`, [TAG.toUpperCase()]);
    assert.ok(alerts.rows[0].n > 0);
  });
});

describe("/auth/me", () => {
  it("cookie → ຜູ້ໃຊ້ + ສິດ; ບໍ່ login → 401", async () => {
    const me = await api.json<{ id: string; username: string; name: string }>("GET", "/auth/me", { cookie: userCookie });
    assert.deepEqual([me.id, me.username, me.name], [userId, TAG, "E2E core"]);
    assert.equal((await api.call("GET", "/auth/me")).status, 401);
  });

  it("Bearer (ແບບທີ່ jwt callback ຂອງ web ສົ່ງ) ໃຊ້ໄດ້; tokenVersion ບໍ່ກົງ → 401", async () => {
    const bearer = async (tokenVersion: number) =>
      encode({ token: { sub: userId, id: userId, tokenVersion }, secret: process.env.AUTH_SECRET!, salt: COOKIE, maxAge: 60 });
    const ok = await fetch(`${api.base}/auth/me`, { headers: { authorization: `Bearer ${await bearer(0)}` } });
    assert.equal(ok.status, 200);
    const stale = await fetch(`${api.base}/auth/me`, { headers: { authorization: `Bearer ${await bearer(1)}` } });
    assert.equal(stale.status, 401);
  });
});

describe("ຂໍ້ມູນຮ້ານ", () => {
  it("ຊື່ຮ້ານ + ໂລໂກ້ ບໍ່ຕ້ອງ login; ການຕັ້ງຄ່າ / ເຣດ / QR / ຟອນ ຕ້ອງ login", async () => {
    const name = await api.json<{ name: string }>("GET", "/shop/name");
    assert.equal(typeof name.name, "string");
    assert.ok([200, 404].includes((await api.call("GET", "/shop/logo")).status));
    for (const p of ["/shop/settings", "/shop/rates", "/shop/qr", "/shop/font"]) {
      assert.equal((await api.call("GET", p)).status, 401, p);
    }
    const s = await api.json<{ shop_name: string }>("GET", "/shop/settings", { cookie: userCookie });
    assert.equal(s.shop_name, name.name);
    const rates = await api.json<{ THB: number; USD: number }>("GET", "/shop/rates", { cookie: userCookie });
    assert.equal(typeof rates.USD, "number");
  });
});

describe("ແຈ້ງເຕືອນ", () => {
  it("ເຫັນແຕ່ຂອງຕົນເອງ; app ຜິດ → 400", async () => {
    const r = await api.json<{ unread: number; items: { id: string }[] }>("GET", "/notifications?app=retail", { cookie: userCookie });
    assert.equal(r.unread, 2);
    assert.deepEqual(r.items.map((i) => i.id).sort(), noteIds.slice(0, 2).sort());
    assert.equal((await api.call("GET", "/notifications?app=nope", { cookie: userCookie })).status, 400);
    assert.deepEqual(await api.json("GET", "/notifications/unread-by-app", { cookie: userCookie }), { retail: 2 });
  });

  it("ໝາຍອ່ານ: ຂອງຄົນອື່ນບໍ່ປ່ຽນ; ອ່ານທັງໝົດໃນແອັບ", async () => {
    await api.json("POST", `/notifications/${noteIds[2]}/read`, { cookie: userCookie });
    assert.equal((await db.query(`SELECT "readAt" FROM notifications WHERE id = $1`, [noteIds[2]])).rows[0].readAt, null);
    await api.json("POST", `/notifications/${noteIds[0]}/read`, { cookie: userCookie });
    assert.equal((await api.json<{ unread: number }>("GET", "/notifications?app=retail", { cookie: userCookie })).unread, 1);
    await api.json("POST", "/notifications/read-all", { cookie: userCookie, json: { app: "retail" } });
    assert.equal((await api.json<{ unread: number }>("GET", "/notifications?app=retail", { cookie: userCookie })).unread, 0);
    assert.equal((await db.query(`SELECT "readAt" FROM notifications WHERE id = $1`, [noteIds[2]])).rows[0].readAt, null);
  });
});

describe("ແອັບຜູ້ບໍລິຫານ + launcher", () => {
  it("VIEW: ພາບລວມໄດ້ ແຕ່ບໍ່ມີຕົວເລກເງິນ; ລາຍງານຕ້ອງ MANAGE", async () => {
    const d = await api.json<{ todaySales: unknown[]; overview: { money: unknown; pendingPo: number } }>("GET", "/exec/dashboard", { cookie: userCookie });
    assert.ok(Array.isArray(d.todaySales));
    assert.equal(d.overview.money, null);
    assert.equal(typeof d.overview.pendingPo, "number");
    assert.equal((await api.call("GET", "/exec/reports?from=2026-01-01&to=2026-02-01", { cookie: userCookie })).status, 403);
  });

  it("ເຈົ້າຂອງ: ມີຕົວເລກເງິນ, ລາຍງານໄດ້, ວັນທີຜິດ → 400", async () => {
    const d = await api.json<{ overview: { money: { cash: number } | null } }>("GET", "/exec/dashboard", { cookie: ownerCookie });
    assert.equal(typeof d.overview.money?.cash, "number");
    const r = await api.json<{ sales: unknown[]; expenseAgg: unknown }>("GET", "/exec/reports?from=2026-01-01T00:00:00Z&to=2027-01-01T00:00:00Z", { cookie: ownerCookie });
    assert.ok(Array.isArray(r.sales));
    assert.equal((await api.call("GET", "/exec/reports?from=x&to=y", { cookie: ownerCookie })).status, 400);
    assert.deepEqual(await api.json("POST", "/exec/product-names", { cookie: ownerCookie, json: { ids: ["nope"] } }), []);
  });

  it("ຕົວເລກ launcher ຄິດສະເພາະແອັບທີ່ມີສິດ", async () => {
    const c = await api.json<Record<string, number>>("GET", "/exec/app-counts?apps=retail,hr,purchasing", { cookie: userCookie });
    assert.deepEqual(Object.keys(c), ["retail"]);
  });
});
