// E2E ຂອງ api ແອັບຂົນສົ່ງ: ແລ່ນ api ແທ້ (dist/main.js) ແລ້ວຍິງ HTTP — ໃຊ້ຖານຂໍ້ມູນ one_dev ເທົ່ານັ້ນ
// ແລ່ນ: npm run build -w @one/api && npm run test:e2e -w @one/api
import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { spawn, type ChildProcess } from "node:child_process";
import { randomUUID } from "node:crypto";
import path from "node:path";
import { config } from "dotenv";
import pg from "pg";
import { encode } from "@auth/core/jwt";

const ROOT = path.resolve(import.meta.dirname, "../..");
config({ path: path.join(ROOT, ".env"), quiet: true });
const DB_URL = process.env.DATABASE_URL ?? "";
if (!/127\.0\.0\.1:5433\/one_dev|localhost:5433\/one_dev/.test(DB_URL)) {
  throw new Error("e2e ແລ່ນໄດ້ສະເພາະຖານຂໍ້ມູນ one_dev ເທົ່ານັ້ນ");
}

const PORT = 4100;
const BASE = `http://127.0.0.1:${PORT}`;
const COOKIE = "authjs.session-token";
const TAG = `E2EAPI${Date.now()}`;
// PNG 1x1
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");

const db = new pg.Client({ connectionString: DB_URL });
let api: ChildProcess;
let ownerId = "";
let ownerCookie = "";
const outsiderId = `e2e_${randomUUID()}`;
let saleId = "";
let vehicleId = "";
/** ຄ່າລົດທີ່ລຶບແລ້ວ (ລາຍການບັນຊີຍັງຢູ່) — ລ້າງໃນ after() */
const costIdsForCleanup: string[] = [];

async function cookieFor(id: string, tokenVersion: number) {
  const token = await encode({ token: { sub: id, id, tokenVersion }, secret: process.env.AUTH_SECRET!, salt: COOKIE });
  return `${COOKIE}=${token}`;
}

async function call(method: string, p: string, opts: { cookie?: string; json?: unknown; form?: FormData } = {}) {
  const headers: Record<string, string> = {};
  if (opts.cookie) headers.cookie = opts.cookie;
  let body: BodyInit | undefined;
  if (opts.json !== undefined) {
    headers["content-type"] = "application/json";
    body = JSON.stringify(opts.json);
  } else if (opts.form) body = opts.form;
  return fetch(`${BASE}${p}`, { method, headers, body });
}

async function waitHealthy() {
  for (let i = 0; i < 50; i++) {
    try {
      if ((await fetch(`${BASE}/health`)).ok) return;
    } catch {
      /* ຍັງບໍ່ພ້ອມ */
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error("api ບໍ່ເລີ່ມ");
}

before(async () => {
  await db.connect();
  const owner = await db.query(`SELECT u.id, u."tokenVersion" FROM users u JOIN employees e ON e.id = u."employeeId" WHERE e.code = 'E-000'`);
  ownerId = owner.rows[0].id;
  ownerCookie = await cookieFor(ownerId, owner.rows[0].tokenVersion);
  // ຜູ້ໃຊ້ທີ່ບໍ່ມີສິດແອັບໃດເລີຍ
  await db.query(
    `INSERT INTO users (id, username, "passwordHash", name, role, "isActive", "tokenVersion", "updatedAt") VALUES ($1, $1, 'x', 'E2E outsider', 'STAFF', true, 0, now())`,
    [outsiderId]
  );
  // ບິນທີ່ລໍຖ້າຈັດສົ່ງ
  saleId = `e2e_${randomUUID()}`;
  await db.query(
    `INSERT INTO sales (id, code, "userId", subtotal, total, "deliveryStatus", "shipAddress") VALUES ($1, $2, $3, 100000, 100000, 'PENDING', 'E2E address')`,
    [saleId, `${TAG}-INV`, ownerId]
  );
  api = spawn(process.execPath, [path.join(ROOT, "api/dist/main.js")], {
    env: { ...process.env, API_PORT: String(PORT) },
    stdio: ["ignore", "ignore", "inherit"],
  });
  await waitHealthy();
});

after(async () => {
  api?.kill();
  const trips = await db.query(`SELECT t.id FROM delivery_trips t JOIN delivery_stops s ON s."tripId" = t.id WHERE s."saleId" = $1`, [saleId]);
  const tripIds = trips.rows.map((r) => r.id);
  const costs = await db.query(`SELECT id FROM vehicle_costs WHERE "vehicleId" = $1`, [vehicleId]);
  const costIds = [...costs.rows.map((r) => r.id), ...costIdsForCleanup];
  const jv = await db.query(`SELECT id FROM journal_entries WHERE "refType" = 'vehicleCost' AND "refId" = ANY($1)`, [costIds]);
  const jvIds = jv.rows.map((r) => r.id);
  await db.query(`DELETE FROM journal_lines WHERE "entryId" = ANY($1)`, [jvIds]);
  await db.query(`DELETE FROM journal_entries WHERE id = ANY($1) AND "reversalOfId" IS NOT NULL`, [jvIds]);
  await db.query(`DELETE FROM journal_entries WHERE id = ANY($1)`, [jvIds]);
  await db.query(`DELETE FROM delivery_proofs WHERE "stopId" IN (SELECT id FROM delivery_stops WHERE "tripId" = ANY($1))`, [tripIds]);
  await db.query(`DELETE FROM delivery_stops WHERE "tripId" = ANY($1)`, [tripIds]);
  await db.query(`DELETE FROM vehicle_costs WHERE "vehicleId" = $1`, [vehicleId]);
  const codes = await db.query(`SELECT code FROM delivery_trips WHERE id = ANY($1)`, [tripIds]);
  await db.query(`DELETE FROM notifications WHERE title = ANY($1) OR title = $2`, [codes.rows.map((r) => r.code), `${TAG}-INV`]);
  await db.query(`DELETE FROM delivery_trips WHERE id = ANY($1)`, [tripIds]);
  await db.query(`DELETE FROM vehicles WHERE id = $1`, [vehicleId]);
  await db.query(`DELETE FROM sales WHERE id = $1`, [saleId]);
  await db.query(`DELETE FROM audit_logs WHERE "refId" = ANY($1)`, [[...tripIds, saleId, vehicleId]]);
  await db.query(`DELETE FROM users WHERE id = $1`, [outsiderId]);
  await db.end();
});

describe("auth + ສິດ", () => {
  it("health ບໍ່ຕ້ອງ login", async () => {
    assert.equal((await call("GET", "/health")).status, 200);
  });

  it("ບໍ່ມີ cookie → 401", async () => {
    assert.equal((await call("GET", "/delivery/board")).status, 401);
  });

  it("cookie ປອມ → 401", async () => {
    assert.equal((await call("GET", "/delivery/board", { cookie: `${COOKIE}=garbage` })).status, 401);
  });

  it("ບໍ່ມີສິດແອັບຂົນສົ່ງ → 403", async () => {
    const cookie = await cookieFor(outsiderId, 0);
    assert.equal((await call("GET", "/delivery/board", { cookie })).status, 403);
  });

  it("ບັງຄັບອອກ (tokenVersion ປ່ຽນ) → 401", async () => {
    const cookie = await cookieFor(outsiderId, 0);
    await db.query(`UPDATE users SET "tokenVersion" = 1 WHERE id = $1`, [outsiderId]);
    assert.equal((await call("GET", "/delivery/board", { cookie })).status, 401);
  });
});

describe("ຖ້ຽວສົ່ງເຄື່ອງ", () => {
  it("ສ້າງລົດ", async () => {
    const r = await call("PUT", "/delivery/vehicles", { cookie: ownerCookie, json: { plate: TAG, name: "E2E truck" } });
    assert.deepEqual(await r.json(), { ok: true });
    const list = (await (await call("GET", "/delivery/vehicles", { cookie: ownerCookie })).json()) as { id: string; plate: string }[];
    vehicleId = list.find((v) => v.plate === TAG)!.id;
    assert.ok(vehicleId);
  });

  it("ບິນຂຶ້ນກະດານ → ຈັດຖ້ຽວ → ເລີ່ມ → ສົ່ງພ້ອມຮູບ → ຖ້ຽວຈົບເອງ", async () => {
    const board = (await (await call("GET", "/delivery/board", { cookie: ownerCookie })).json()) as { sales: { id: string }[] };
    assert.ok(board.sales.some((s) => s.id === saleId), "ບິນຕ້ອງຢູ່ໃນກະດານ");

    const bad = await call("POST", "/delivery/trips", { cookie: ownerCookie, json: { vehicleId } });
    assert.equal(((await bad.json()) as { ok: boolean }).ok, false);

    const created = (await (
      await call("POST", "/delivery/trips", {
        cookie: ownerCookie,
        json: { vehicleId, driverId: ownerId, date: new Date().toISOString().slice(0, 10), saleIds: [saleId] },
      })
    ).json()) as { ok: boolean; code: string };
    assert.equal(created.ok, true);
    assert.match(created.code, /^DLV-/);

    const trips = (await (await call("GET", "/delivery/my-trips", { cookie: ownerCookie })).json()) as {
      active: { id: string; code: string; stops: { id: string }[] }[];
    };
    const trip = trips.active.find((t) => t.code === created.code)!;
    assert.ok(trip);

    assert.deepEqual(await (await call("POST", `/delivery/trips/${trip.id}/start`, { cookie: ownerCookie })).json(), { ok: true });

    const form = new FormData();
    form.set("receiverName", "E2E receiver");
    form.set("photo", new Blob([PNG], { type: "image/png" }), "proof.png");
    const delivered = await call("POST", `/delivery/stops/${trip.stops[0].id}/deliver`, { cookie: ownerCookie, form });
    assert.deepEqual(await delivered.json(), { ok: true });

    const all = (await (await call("GET", "/delivery/trips", { cookie: ownerCookie })).json()) as {
      code: string;
      status: string;
      stops: { status: string; proofIds: string[] }[];
    }[];
    const done = all.find((t) => t.code === created.code)!;
    assert.equal(done.status, "DONE");
    assert.equal(done.stops[0].status, "DELIVERED");
    assert.equal(done.stops[0].proofIds.length, 1);

    const img = await call("GET", `/delivery/proofs/${done.stops[0].proofIds[0]}`, { cookie: ownerCookie });
    assert.equal(img.status, 200);
    assert.equal(img.headers.get("content-type"), "image/png");
    assert.equal(Buffer.from(await img.arrayBuffer()).length, PNG.length);

    const sale = await db.query(`SELECT "deliveryStatus" FROM sales WHERE id = $1`, [saleId]);
    assert.equal(sale.rows[0].deliveryStatus, "DELIVERED");
  });

  it("ຮູບຜິດປະເພດ ຖືກປະຕິເສດ", async () => {
    const form = new FormData();
    form.set("photo", new Blob(["hello"], { type: "text/plain" }), "x.txt");
    const r = await call("POST", `/delivery/stops/nope/deliver`, { cookie: ownerCookie, form });
    assert.equal(((await r.json()) as { ok: boolean }).ok, false);
  });
});

describe("ຄ່າລົດ → ບັນຊີ", () => {
  it("ລົງບັນຊີ Dr = Cr, ລຶບແລ້ວກັບລາຍການ", async () => {
    const r = await call("POST", "/delivery/vehicles/costs", {
      cookie: ownerCookie,
      json: { vehicleId, date: new Date().toISOString().slice(0, 10), type: "FUEL", amount: 250000, method: "CASH" },
    });
    assert.deepEqual(await r.json(), { ok: true });
    const cost = await db.query(`SELECT id FROM vehicle_costs WHERE "vehicleId" = $1`, [vehicleId]);
    const costId = cost.rows[0].id;
    const sums = async () =>
      (
        await db.query(
          `SELECT COALESCE(SUM(l.debit),0)::float AS dr, COALESCE(SUM(l.credit),0)::float AS cr, COUNT(DISTINCT e.id)::int AS n
           FROM journal_entries e JOIN journal_lines l ON l."entryId" = e.id WHERE e."refType" = 'vehicleCost' AND e."refId" = $1`,
          [costId]
        )
      ).rows[0];
    const posted = await sums();
    assert.equal(posted.n, 1);
    assert.equal(posted.dr, 250000);
    assert.equal(posted.dr, posted.cr);

    const del = await call("DELETE", `/delivery/vehicles/costs/${costId}`, { cookie: ownerCookie });
    assert.deepEqual(await del.json(), { ok: true });
    const reversed = await db.query(
      `SELECT COUNT(*)::int AS n FROM journal_entries WHERE "refType" = 'vehicleCost' AND "refId" = $1 AND "reversalOfId" IS NOT NULL`,
      [costId]
    );
    assert.equal(reversed.rows[0].n, 1);
    // ລຶບແລ້ວ ໃຫ້ຮັກສາລາຍການບັນຊີໄວ້ (append-only) — ລ້າງໃນ after() ດ້ວຍ costId ນີ້
    costIdsForCleanup.push(costId);
  });
});
