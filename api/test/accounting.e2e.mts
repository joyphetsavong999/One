// E2E ຂອງ api ແອັບບັນຊີ: ລະດັບສິດ (VIEW/EDIT/MANAGE), ຄ່າໃຊ້ຈ່າຍ, ລົງເອງ, ປິດງວດ, ຈ່າຍຜູ້ສະໜອງ, ງົບສົມດຸນ
import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { cookieFor, newDb, ownerOf, startApi, type Api } from "./helpers.mts";

const TAG = `E2EACC${Date.now()}`;
// ງວດທີ່ບໍ່ຊ້ຳກັບຂໍ້ມູນຈິງ
const YEAR = 2097;
const MONTH = 1 + (Date.now() % 12);
const IN_PERIOD = `${YEAR}-${String(MONTH).padStart(2, "0")}-10`;
const today = () => new Date().toISOString().slice(0, 10);

const db = newDb();
let api: Api;
let ownerCookie = "";
const staffId = `e2e_${randomUUID()}`;
const outsiderId = `e2e_${randomUUID()}`;
const supplierId = `e2e_${randomUUID()}`;
let staffCookie = "";
let expAccountId = "";
let cashAccountId = "";
const expenseIds: string[] = [];
const journalIds: string[] = [];

/** ລາຍການບັນຊີ (+ ແຖວ) ຂອງເອກະສານ */
async function entriesOf(refType: string, refId: string) {
  const r = await db.query(
    `SELECT e.id, COALESCE(SUM(l.debit),0)::float AS dr, COALESCE(SUM(l.credit),0)::float AS cr, (e."reversalOfId" IS NOT NULL) AS reversal
     FROM journal_entries e JOIN journal_lines l ON l."entryId" = e.id WHERE e."refType" = $1 AND e."refId" = $2 GROUP BY e.id`,
    [refType, refId]
  );
  journalIds.push(...r.rows.map((x) => x.id));
  return r.rows as { id: string; dr: number; cr: number; reversal: boolean }[];
}

async function setLevel(level: "VIEW" | "EDIT") {
  await db.query(`DELETE FROM user_app_access WHERE "userId" = $1`, [staffId]);
  await db.query(`INSERT INTO user_app_access (id, "userId", app, level) VALUES ($1, $2, 'accounting', $3)`, [`e2e_${randomUUID()}`, staffId, level]);
}

before(async () => {
  await db.connect();
  const owner = await ownerOf(db);
  ownerCookie = await cookieFor(owner.id, owner.tokenVersion);
  for (const [id, name] of [[staffId, "E2E accountant"], [outsiderId, "E2E outsider"]]) {
    await db.query(
      `INSERT INTO users (id, username, "passwordHash", name, role, "isActive", "tokenVersion", "updatedAt") VALUES ($1, $1, 'x', $2, 'STAFF', true, 0, now())`,
      [id, name]
    );
  }
  await db.query(`INSERT INTO suppliers (id, name) VALUES ($1, $2)`, [supplierId, TAG]);
  staffCookie = await cookieFor(staffId);
  expAccountId = (await db.query(`SELECT id FROM accounts WHERE code = '5399'`)).rows[0].id;
  cashAccountId = (await db.query(`SELECT id FROM accounts WHERE code = '1101'`)).rows[0].id;
  api = await startApi(4102);
});

after(async () => {
  api?.stop();
  // ປິດ connection ສະເໝີ — ຖ້າລ້າງຂໍ້ມູນລົ້ມ ໃຫ້ເຫັນ error ແທນທີ່ຈະຄ້າງ
  try {
    const manual = await db.query(`SELECT id FROM journal_entries WHERE memo LIKE $1`, [`${TAG}%`]);
    const pays = await db.query(`SELECT id FROM supplier_payments WHERE "supplierId" = $1`, [supplierId]);
    for (const p of pays.rows) await entriesOf("supplierPayment", p.id);
    const ids = [...new Set([...journalIds, ...manual.rows.map((r) => r.id)])];
    await db.query(`DELETE FROM journal_lines WHERE "entryId" = ANY($1)`, [ids]);
    await db.query(`DELETE FROM journal_entries WHERE id = ANY($1) AND "reversalOfId" IS NOT NULL`, [ids]);
    await db.query(`DELETE FROM journal_entries WHERE id = ANY($1)`, [ids]);
    await db.query(`DELETE FROM expenses WHERE id = ANY($1)`, [expenseIds]);
    await db.query(`DELETE FROM supplier_payments WHERE "supplierId" = $1`, [supplierId]);
    await db.query(`DELETE FROM suppliers WHERE id = $1`, [supplierId]);
    await db.query(`DELETE FROM fiscal_periods WHERE year = $1 AND month = $2`, [YEAR, MONTH]);
    await db.query(`DELETE FROM audit_logs WHERE "userId" = $1 OR "refId" = ANY($2) OR "refId" = $3`, [staffId, [...expenseIds, ...ids, ...pays.rows.map((r) => r.id)], `${YEAR}-${MONTH}`]);
    await db.query(`DELETE FROM users WHERE id = ANY($1)`, [[staffId, outsiderId]]);
  } finally {
    await db.end();
  }
});

describe("ລະດັບສິດ", () => {
  it("ບໍ່ມີສິດບັນຊີ → 403", async () => {
    assert.equal((await api.call("GET", "/accounting/journal", { cookie: await cookieFor(outsiderId) })).status, 403);
  });

  it("VIEW: ອ່ານໄດ້, ບັນທຶກຄ່າໃຊ້ຈ່າຍ / ເບິ່ງງວດ ບໍ່ໄດ້", async () => {
    await setLevel("VIEW");
    assert.equal((await api.call("GET", "/accounting/journal", { cookie: staffCookie })).status, 200);
    assert.equal((await api.call("GET", "/accounting/statements", { cookie: staffCookie })).status, 200);
    assert.equal((await api.call("PUT", "/accounting/expenses", { cookie: staffCookie, json: {} })).status, 403);
    assert.equal((await api.call("GET", "/accounting/periods", { cookie: staffCookie })).status, 403);
  });
});

describe("ຄ່າໃຊ້ຈ່າຍ → ບັນຊີ", () => {
  it("EDIT ບັນທຶກ → Dr = Cr; ແກ້ໄຂ → ກັບລາຍການເກົ່າ + ລົງໃໝ່; ລຶບຕ້ອງ MANAGE", async () => {
    await setLevel("EDIT");
    const bad = await api.json("PUT", "/accounting/expenses", { cookie: staffCookie, json: { date: today(), accountId: cashAccountId, amount: 1 } });
    assert.deepEqual(bad, { ok: false, error: "ກະລຸນາເລືອກບັນຊີຄ່າໃຊ້ຈ່າຍ" });

    const r = await api.json("PUT", "/accounting/expenses", {
      cookie: staffCookie,
      json: { date: today(), accountId: expAccountId, method: "CASH", amount: 123456, note: TAG },
    });
    assert.deepEqual(r, { ok: true });
    const page = await api.json<{ expenses: { id: string; note: string | null; amount: string }[] }>("GET", "/accounting/expenses", { cookie: staffCookie });
    const exp = page.expenses.find((e) => e.note === TAG)!;
    expenseIds.push(exp.id);
    assert.equal(Number(exp.amount), 123456);
    let je = await entriesOf("expense", exp.id);
    assert.equal(je.length, 1);
    assert.equal(je[0].dr, 123456);
    assert.equal(je[0].dr, je[0].cr);

    const edit = await api.json("PUT", "/accounting/expenses", {
      cookie: staffCookie,
      json: { id: exp.id, date: today(), accountId: expAccountId, method: "TRANSFER", amount: 200000, note: TAG },
    });
    assert.deepEqual(edit, { ok: true });
    je = await entriesOf("expense", exp.id);
    assert.equal(je.length, 3); // ເດີມ + ກັບລາຍການ + ໃໝ່
    assert.equal(je.filter((e) => e.reversal).length, 1);

    assert.equal((await api.call("DELETE", `/accounting/expenses/${exp.id}`, { cookie: staffCookie })).status, 403);
    assert.deepEqual(await api.json("DELETE", `/accounting/expenses/${exp.id}`, { cookie: ownerCookie }), { ok: true });
    je = await entriesOf("expense", exp.id);
    assert.equal(je.length, 4);
  });
});

describe("ລົງເອງ + ປິດງວດ", () => {
  it("ລົງເອງຕ້ອງ MANAGE ແລະ Dr = Cr", async () => {
    const lines = (dr: number, cr: number) => [
      { accountId: expAccountId, debit: dr, credit: 0 },
      { accountId: cashAccountId, debit: 0, credit: cr },
    ];
    assert.equal((await api.call("POST", "/accounting/journal", { cookie: staffCookie, json: { date: today(), memo: TAG, lines: lines(1, 1) } })).status, 403);
    assert.deepEqual(await api.json("POST", "/accounting/journal", { cookie: ownerCookie, json: { date: today(), memo: TAG, lines: lines(100, 90) } }), {
      ok: false,
      error: "Dr ແລະ Cr ຕ້ອງເທົ່າກັນ",
    });
    const ok = await api.json<{ ok: boolean; code: string }>("POST", "/accounting/journal", { cookie: ownerCookie, json: { date: today(), memo: TAG, lines: lines(100, 100) } });
    assert.equal(ok.ok, true);
    assert.match(ok.code, /^JV-/);
    const journal = await api.json<{ entries: { code: string; source: string }[] }>("GET", "/accounting/journal", { cookie: ownerCookie });
    assert.equal(journal.entries.find((e) => e.code === ok.code)?.source, "MANUAL");
  });

  it("ປິດງວດ → ລົງລາຍການໃນງວດນັ້ນບໍ່ໄດ້; ເປີດຄືນ → ລົງໄດ້", async () => {
    const period = { year: YEAR, month: MONTH };
    const entry = { date: IN_PERIOD, memo: `${TAG} period`, lines: [{ accountId: expAccountId, debit: 5, credit: 0 }, { accountId: cashAccountId, debit: 0, credit: 5 }] };
    assert.deepEqual(await api.json("POST", "/accounting/periods/close", { cookie: ownerCookie, json: period }), { ok: true });
    const periods = await api.json<{ year: number; month: number; status: string }[]>("GET", "/accounting/periods", { cookie: ownerCookie });
    assert.equal(periods.find((p) => p.year === YEAR && p.month === MONTH)?.status, "CLOSED");
    assert.deepEqual(await api.json("POST", "/accounting/journal", { cookie: ownerCookie, json: entry }), { ok: false, error: "ງວດບັນຊີຂອງວັນທີນີ້ປິດແລ້ວ" });
    assert.deepEqual(await api.json("POST", "/accounting/periods/reopen", { cookie: ownerCookie, json: period }), { ok: true });
    assert.equal((await api.json<{ ok: boolean }>("POST", "/accounting/journal", { cookie: ownerCookie, json: entry })).ok, true);
  });
});

describe("ເຈົ້າໜີ້ + ງົບ", () => {
  it("ຈ່າຍຜູ້ສະໜອງ (EDIT) → PAY-, ສະແດງໃນໜ້າເຈົ້າໜີ້, Dr = Cr", async () => {
    const r = await api.json<{ ok: boolean; code: string }>("POST", "/accounting/supplier-payments", {
      cookie: staffCookie,
      json: { supplierId, method: "CASH", amount: 75000, note: TAG },
    });
    assert.equal(r.ok, true);
    assert.match(r.code, /^PAY-/);
    const page = await api.json<{ rows: { id: string; paid: number; balance: number }[]; payments: { code: string }[] }>("GET", "/accounting/payables", { cookie: staffCookie });
    const row = page.rows.find((x) => x.id === supplierId)!;
    assert.equal(row.paid, 75000);
    assert.equal(row.balance, -75000);
    assert.ok(page.payments.some((p) => p.code === r.code));
    const pay = (await db.query(`SELECT id FROM supplier_payments WHERE code = $1`, [r.code])).rows[0];
    const je = await entriesOf("supplierPayment", pay.id);
    assert.equal(je.length, 1);
    assert.equal(je[0].dr, je[0].cr);
  });

  it("ງົບທົດລອງ ແລະງົບດຸ່ນດ່ຽງ ທັງລະບົບສົມດຸນ; ບັນຊີແຍກປະເພດເງິນສົດ", async () => {
    const st = await api.json<{ tb: { balanced: boolean; totalDebit: number }; bs: { balanced: boolean }; pl: { netProfit: number } }>(
      "GET",
      `/accounting/statements?from=2000-01-01&to=${today()}`,
      { cookie: staffCookie }
    );
    assert.equal(st.tb.balanced, true);
    assert.equal(st.bs.balanced, true);
    assert.equal(typeof st.pl.netProfit, "number");
    const ledger = await api.json<{ account: { code: string }; closing: number }>("GET", "/accounting/ledger?acc=1101", { cookie: staffCookie });
    assert.equal(ledger.account.code, "1101");
    assert.equal(typeof ledger.closing, "number");
  });
});
