// E2E ຂອງ api ແອັບ HR: ສິດ (ຕົນເອງ vs MANAGE), ລົງເວລາ, ລາພັກ, ເງິນເດືອນ → ບັນຊີ, ລາອອກ → 401
import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { cookieFor, newDb, ownerOf, startApi, type Api } from "./helpers.mts";

const TAG = `E2EHR${Date.now()}`;
// ເດືອນທີ່ບໍ່ຊ້ຳກັບຂໍ້ມູນຈິງ / e2e ອື່ນ
const YEAR = 2098;
const MONTH = 1 + (Date.now() % 12);

const db = newDb();
let api: Api;
let ownerCookie = "";
let empId = "";
let empCode = "";
let staffId = "";
let staffCookie = "";
let runId = "";
const outsiderId = `e2e_${randomUUID()}`;

before(async () => {
  await db.connect();
  const owner = await ownerOf(db);
  ownerCookie = await cookieFor(owner.id, owner.tokenVersion);
  await db.query(
    `INSERT INTO users (id, username, "passwordHash", name, role, "isActive", "tokenVersion", "updatedAt") VALUES ($1, $1, 'x', 'E2E outsider', 'STAFF', true, 0, now())`,
    [outsiderId]
  );
  api = await startApi(4101);
});

after(async () => {
  api?.stop();
  // ປິດ connection ສະເໝີ — ຖ້າລ້າງຂໍ້ມູນລົ້ມ ໃຫ້ເຫັນ error ແທນທີ່ຈະຄ້າງ
  try {
    const jv = await db.query(`SELECT id FROM journal_entries WHERE "refType" = 'payroll' AND "refId" = $1`, [runId]);
    const jvIds = jv.rows.map((r) => r.id);
    await db.query(`DELETE FROM journal_lines WHERE "entryId" = ANY($1)`, [jvIds]);
    await db.query(`DELETE FROM journal_entries WHERE id = ANY($1) AND "reversalOfId" IS NOT NULL`, [jvIds]);
    await db.query(`DELETE FROM journal_entries WHERE id = ANY($1)`, [jvIds]);
    await db.query(`DELETE FROM payslips WHERE "runId" = $1`, [runId]);
    await db.query(`DELETE FROM payroll_runs WHERE id = $1`, [runId]);
    const leaves = await db.query(`SELECT id FROM leave_requests WHERE "employeeId" = $1`, [empId]);
    await db.query(`DELETE FROM leave_requests WHERE "employeeId" = $1`, [empId]);
    await db.query(`DELETE FROM attendance WHERE "employeeId" = $1`, [empId]);
    await db.query(`DELETE FROM notifications WHERE "userId" = $1 OR title LIKE $2`, [staffId, `%(${empCode})`]);
    await db.query(`DELETE FROM audit_logs WHERE "refId" = ANY($1) OR "userId" = $2`, [[empId, runId, ...leaves.rows.map((r) => r.id)], staffId]);
    await db.query(`DELETE FROM users WHERE id = ANY($1)`, [[staffId, outsiderId]]);
    await db.query(`DELETE FROM employees WHERE id = $1`, [empId]);
  } finally {
    await db.end();
  }
});

describe("ພະນັກງານ + ສິດ", () => {
  it("ບໍ່ມີສິດ HR → 403, ແຕ່ລົງເວລາໄດ້ (ບອກວ່າບໍ່ຜູກພະນັກງານ)", async () => {
    const cookie = await cookieFor(outsiderId);
    assert.equal((await api.call("GET", "/hr/employees", { cookie })).status, 403);
    const r = await api.json("POST", "/hr/attendance/check-in", { cookie });
    assert.equal(r.ok, false);
    assert.equal(r.error, "ບັນຊີນີ້ບໍ່ໄດ້ຜູກກັບພະນັກງານ");
  });

  it("MANAGE ເພີ່ມພະນັກງານ → ໄດ້ລະຫັດ E-nnn + ບັນຊີ login", async () => {
    const r = await api.json<{ ok: boolean; code: string }>("PUT", "/hr/employees", {
      cookie: ownerCookie,
      json: { name: TAG, baseSalary: 2_600_000 },
    });
    assert.equal(r.ok, true);
    assert.match(r.code, /^E-\d{3}$/);
    empCode = r.code;
    const row = await db.query(`SELECT e.id, u.id AS "userId" FROM employees e JOIN users u ON u."employeeId" = e.id WHERE e.code = $1`, [empCode]);
    empId = row.rows[0].id;
    staffId = row.rows[0].userId;
    // ໃຫ້ສິດ HR ລະດັບເບິ່ງ (ເຂົ້າມາລົງເວລາ / ຂໍລາພັກ)
    await db.query(`INSERT INTO user_app_access (id, "userId", app, level) VALUES ($1, $2, 'hr', 'VIEW')`, [`e2e_${randomUUID()}`, staffId]);
    staffCookie = await cookieFor(staffId);
  });

  it("ສິດເບິ່ງ: ບໍ່ເຫັນເງິນເດືອນ, ເຂົ້າເງິນເດືອນບໍ່ໄດ້", async () => {
    const list = await api.json<{ code: string; baseSalary: number | null }[]>("GET", "/hr/employees", { cookie: staffCookie });
    assert.equal(list.find((e) => e.code === empCode)!.baseSalary, null);
    const asOwner = await api.json<{ code: string; baseSalary: number | null }[]>("GET", "/hr/employees", { cookie: ownerCookie });
    assert.equal(asOwner.find((e) => e.code === empCode)!.baseSalary, 2_600_000);
    assert.equal((await api.call("GET", "/hr/payroll", { cookie: staffCookie })).status, 403);
    assert.equal((await api.call("PUT", "/hr/employees", { cookie: staffCookie, json: { name: "x" } })).status, 403);
  });
});

describe("ລົງເວລາ + ລາພັກ", () => {
  it("ລົງເວລາເຂົ້າ (ຊ້ຳບໍ່ໄດ້) → ອອກ; ເຫັນແຕ່ຂອງຕົນເອງ", async () => {
    assert.deepEqual(await api.json("POST", "/hr/attendance/check-in", { cookie: staffCookie }), { ok: true });
    assert.deepEqual(await api.json("POST", "/hr/attendance/check-in", { cookie: staffCookie }), { ok: false, error: "ມື້ນີ້ລົງເວລາເຂົ້າແລ້ວ" });
    assert.deepEqual(await api.json("POST", "/hr/attendance/check-out", { cookie: staffCookie }), { ok: true });
    const page = await api.json<{ today: { checkOut: string | null }; rows: { code: string }[] }>("GET", "/hr/attendance", { cookie: staffCookie });
    assert.ok(page.today.checkOut);
    assert.ok(page.rows.length >= 1 && page.rows.every((r) => r.code === empCode));
  });

  it("ຂໍລາ → ຜູ້ຈັດການອະນຸມັດ; ພະນັກງານອະນຸມັດເອງບໍ່ໄດ້", async () => {
    // ວັນທີ 10–12 ຂອງເດືອນທົດສອບ: ຈຳນວນມື້ເຮັດວຽກ (ບໍ່ນັບວັນອາທິດ) ກວດຕອນຄິດເງິນເດືອນ
    const r = await api.json("POST", "/hr/leave", {
      cookie: staffCookie,
      json: { type: "UNPAID", startDate: `${YEAR}-${String(MONTH).padStart(2, "0")}-10`, endDate: `${YEAR}-${String(MONTH).padStart(2, "0")}-12`, reason: TAG },
    });
    assert.deepEqual(r, { ok: true });
    const mine = await api.json<{ linked: boolean; mine: { id: string; days: number; status: string }[]; all: unknown }>("GET", "/hr/leave", { cookie: staffCookie });
    assert.equal(mine.linked, true);
    assert.equal(mine.all, null);
    assert.equal(mine.mine.length, 1);
    const leaveId = mine.mine[0].id;
    assert.equal((await api.call("POST", `/hr/leave/${leaveId}/decide`, { cookie: staffCookie, json: { approve: true } })).status, 403);
    assert.deepEqual(await api.json("POST", `/hr/leave/${leaveId}/decide`, { cookie: ownerCookie, json: { approve: true } }), { ok: true });
    assert.deepEqual(await api.json("POST", `/hr/leave/${leaveId}/decide`, { cookie: ownerCookie, json: { approve: true } }), { ok: false, error: "ຄຳຂໍນີ້ພິຈາລະນາແລ້ວ" });
    const n = await db.query(`SELECT COUNT(*)::int AS n FROM notifications WHERE "userId" = $1 AND type = 'leave.decided'`, [staffId]);
    assert.equal(n.rows[0].n, 1);
  });
});

describe("ເງິນເດືອນ → ບັນຊີ", () => {
  it("ຮ່າງ (ຫັກລາບໍ່ຮັບເງິນ) → ແກ້ສະລິບ → ອະນຸມັດ → ຈ່າຍ, ທຸກລາຍການ Dr = Cr", async () => {
    const created = await api.json<{ ok: boolean; code: string }>("POST", "/hr/payroll", { cookie: ownerCookie, json: { year: YEAR, month: MONTH } });
    assert.equal(created.ok, true);
    assert.match(created.code, /^PY-/);
    const runs = await api.json<{ id: string; code: string; payslips: { id: string; code: string; unpaidDays: number; net: number }[] }[]>("GET", "/hr/payroll", { cookie: ownerCookie });
    const run = runs.find((r) => r.code === created.code)!;
    runId = run.id;
    const slip = run.payslips.find((p) => p.code === empCode)!;
    const leaveDays = (await db.query(`SELECT days::float AS d FROM leave_requests WHERE "employeeId" = $1`, [empId])).rows[0].d;
    assert.equal(slip.unpaidDays, leaveDays);
    assert.equal(slip.net, Math.round((2_600_000 - (2_600_000 / 26) * leaveDays) * 100) / 100);

    assert.deepEqual(await api.json("PUT", `/hr/payroll/payslips/${slip.id}`, { cookie: ownerCookie, json: { additions: 100000, deductions: 0 } }), { ok: true });
    assert.deepEqual(await api.json("POST", `/hr/payroll/${runId}/pay`, { cookie: ownerCookie, json: { method: "CASH" } }), { ok: false, error: "ຕ້ອງອະນຸມັດກ່ອນຈ່າຍ" });
    assert.deepEqual(await api.json("POST", `/hr/payroll/${runId}/approve`, { cookie: ownerCookie }), { ok: true });
    assert.deepEqual(await api.json("PUT", `/hr/payroll/payslips/${slip.id}`, { cookie: ownerCookie, json: { additions: 1, deductions: 0 } }), { ok: false, error: "ແກ້ໄດ້ສະເພາະຮ່າງ" });
    assert.deepEqual(await api.json("POST", `/hr/payroll/${runId}/pay`, { cookie: ownerCookie, json: { method: "TRANSFER" } }), { ok: true });

    const total = (await db.query(`SELECT SUM(net)::float AS t FROM payslips WHERE "runId" = $1`, [runId])).rows[0].t;
    const je = await db.query(
      `SELECT a.code, SUM(l.debit)::float AS dr, SUM(l.credit)::float AS cr
       FROM journal_entries e JOIN journal_lines l ON l."entryId" = e.id JOIN accounts a ON a.id = l."accountId"
       WHERE e."refType" = 'payroll' AND e."refId" = $1 GROUP BY a.code`,
      [runId]
    );
    const by = Object.fromEntries(je.rows.map((r) => [r.code, r.dr - r.cr]));
    assert.equal(by["5401"], total); // ເງິນເດືອນ
    assert.equal(by["2201"], 0); // ຄ້າງຈ່າຍ ອະນຸມັດ +, ຈ່າຍ − = 0
    assert.equal(by["1102"], -total); // ທະນາຄານ
  });
});

describe("ລາອອກ", () => {
  it("ລາອອກ → session ເກົ່າໃຊ້ບໍ່ໄດ້ທັນທີ (401)", async () => {
    assert.equal((await api.call("GET", "/hr/leave", { cookie: staffCookie })).status, 200);
    const r = await api.json("PUT", "/hr/employees", { cookie: ownerCookie, json: { id: empId, name: TAG, baseSalary: 2_600_000, status: "RESIGNED" } });
    assert.deepEqual(r, { ok: true, code: empCode });
    assert.equal((await api.call("GET", "/hr/leave", { cookie: staffCookie })).status, 401);
  });
});
