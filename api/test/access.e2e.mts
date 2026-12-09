// E2E ຂອງ api ແອັບຈັດການສິດ: ແກ້ໄຂໄດ້ສະເພາະເຈົ້າຂອງຮ້ານ, ກຸ່ມສິດ + ສິດລາຍຄົນ ມີຜົນທັນທີ, ລະຫັດຜ່ານ / ບັງຄັບອອກ
import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { cookieFor, newDb, ownerOf, startApi, type Api } from "./helpers.mts";

const TAG = `E2EAX${Date.now()}`;
const db = newDb();
let api: Api;
let ownerId = "";
let ownerCookie = "";
const viewerId = `e2e_${randomUUID()}`;
let viewerCookie = "";
let roleId = "";
let userId = "";

async function tokenVersionOf(id: string) {
  return (await db.query(`SELECT "tokenVersion" FROM users WHERE id = $1`, [id])).rows[0].tokenVersion as number;
}

before(async () => {
  await db.connect();
  const owner = await ownerOf(db);
  ownerId = owner.id;
  ownerCookie = await cookieFor(owner.id, owner.tokenVersion);
  await db.query(
    `INSERT INTO users (id, username, "passwordHash", name, role, "isActive", "tokenVersion", "updatedAt") VALUES ($1, $1, 'x', 'E2E viewer', 'STAFF', true, 0, now())`,
    [viewerId]
  );
  // ສິດສູງສຸດໃນແອັບຈັດການສິດ ແຕ່ບໍ່ແມ່ນເຈົ້າຂອງຮ້ານ
  await db.query(`INSERT INTO user_app_access (id, "userId", app, level) VALUES ($1, $2, 'access', 'MANAGE')`, [`e2e_${randomUUID()}`, viewerId]);
  viewerCookie = await cookieFor(viewerId);
  api = await startApi(4103);
});

after(async () => {
  api?.stop();
  // ປິດ connection ສະເໝີ — ຖ້າລ້າງຂໍ້ມູນລົ້ມ ໃຫ້ເຫັນ error ແທນທີ່ຈະຄ້າງ
  try {
    const users = await db.query(`SELECT id, "employeeId" FROM users WHERE name LIKE $1`, [`${TAG}%`]);
    const roles = await db.query(`SELECT id FROM access_roles WHERE name LIKE $1`, [`${TAG}%`]);
    const ids = [...users.rows.map((r) => r.id), ...roles.rows.map((r) => r.id), viewerId];
    await db.query(`DELETE FROM audit_logs WHERE "refId" = ANY($1) OR "userId" = ANY($1)`, [ids]);
    await db.query(`DELETE FROM users WHERE id = ANY($1)`, [[...users.rows.map((r) => r.id), viewerId]]);
    await db.query(`DELETE FROM employees WHERE id = ANY($1)`, [users.rows.map((r) => r.employeeId).filter(Boolean)]);
    await db.query(`DELETE FROM employees WHERE name LIKE $1`, [`${TAG}%`]);
    await db.query(`DELETE FROM access_roles WHERE id = ANY($1)`, [roles.rows.map((r) => r.id)]);
  } finally {
    await db.end();
  }
});

describe("ແກ້ໄຂໄດ້ສະເພາະເຈົ້າຂອງຮ້ານ", () => {
  it("ສິດ MANAGE ໃນແອັບ (ບໍ່ແມ່ນເຈົ້າຂອງ): ອ່ານໄດ້, ແກ້ໄຂ / ໃຫ້ສິດຕົນເອງບໍ່ໄດ້", async () => {
    assert.equal((await api.call("GET", "/access/users", { cookie: viewerCookie })).status, 200);
    assert.equal((await api.call("GET", "/access/audit-logs", { cookie: viewerCookie })).status, 200);
    assert.equal((await api.call("PUT", "/access/roles", { cookie: viewerCookie, json: { name: TAG, apps: [], permissions: [] } })).status, 403);
    assert.equal(
      (await api.call("PUT", `/access/users/${viewerId}/access`, { cookie: viewerCookie, json: { apps: [{ app: "accounting", level: "MANAGE" }], permissions: [] } })).status,
      403
    );
    assert.equal((await api.call("POST", `/access/users/${ownerId}/password`, { cookie: viewerCookie, json: { password: "hacked123" } })).status, 403);
  });

  it("ເຈົ້າຂອງຮ້ານປ່ຽນສິດ / ປິດ / ບັງຄັບອອກ ບັນຊີຕົນເອງບໍ່ໄດ້", async () => {
    const me = (await api.json<{ id: string; name: string }[]>("GET", "/access/users", { cookie: ownerCookie })).find((u) => u.id === ownerId)!;
    // ປະຕິເສດ (ເຫດຜົນອາດເປັນ "ຕ້ອງມີເຈົ້າຂອງຮ້ານຢ່າງໜ້ອຍ 1 ຄົນ" ຫຼື "ປ່ຽນສິດຂອງຕົນເອງບໍ່ໄດ້" ແລ້ວແຕ່ຈຳນວນເຈົ້າຂອງ)
    const r = await api.json("PUT", "/access/users", { cookie: ownerCookie, json: { id: ownerId, name: me.name, isOwner: false, isActive: true, roleIds: [] } });
    assert.equal(r.ok, false);
    assert.equal((await db.query(`SELECT role FROM users WHERE id = $1`, [ownerId])).rows[0].role, "OWNER");
    assert.equal((await api.json("POST", `/access/users/${ownerId}/force-logout`, { cookie: ownerCookie })).ok, false);
    assert.equal((await api.json("DELETE", `/access/users/${ownerId}`, { cookie: ownerCookie })).ok, false);
  });
});

describe("ກຸ່ມສິດ + ຜູ້ໃຊ້", () => {
  it("ສ້າງກຸ່ມສິດ (ຊື່ຊ້ຳບໍ່ໄດ້) → ສ້າງຜູ້ໃຊ້ໃນກຸ່ມ → ໄດ້ລະຫັດພະນັກງານ", async () => {
    assert.deepEqual(await api.json("PUT", "/access/roles", { cookie: ownerCookie, json: { name: TAG, apps: [{ app: "hr", level: "VIEW" }], permissions: [] } }), { ok: true });
    assert.deepEqual(await api.json("PUT", "/access/roles", { cookie: ownerCookie, json: { name: TAG, apps: [], permissions: [] } }), { ok: false, error: "ຊື່ກຸ່ມສິດນີ້ມີຢູ່ແລ້ວ" });
    roleId = (await api.json<{ id: string; name: string }[]>("GET", "/access/roles", { cookie: ownerCookie })).find((r) => r.name === TAG)!.id;

    assert.equal((await api.json("PUT", "/access/users", { cookie: ownerCookie, json: { name: `${TAG} user`, password: "123", isOwner: false, isActive: true, roleIds: [roleId] } })).ok, false);
    assert.deepEqual(
      await api.json("PUT", "/access/users", { cookie: ownerCookie, json: { name: `${TAG} user`, password: "secret12", isOwner: false, isActive: true, roleIds: [roleId] } }),
      { ok: true }
    );
    const u = (await api.json<{ id: string; name: string; code: string; roleIds: string[] }[]>("GET", "/access/users", { cookie: ownerCookie })).find((x) => x.name === `${TAG} user`)!;
    userId = u.id;
    assert.match(u.code, /^E-\d{3}$/);
    assert.deepEqual(u.roleIds, [roleId]);
  });

  it("ສິດຈິງ = ກຸ່ມ + ລາຍຄົນ, ມີຜົນທັນທີ", async () => {
    const cookie = await cookieFor(userId, await tokenVersionOf(userId));
    assert.equal((await api.call("GET", "/hr/employees", { cookie })).status, 200); // ຈາກກຸ່ມ
    assert.equal((await api.call("GET", "/delivery/board", { cookie })).status, 403);
    assert.deepEqual(await api.json("PUT", `/access/users/${userId}/access`, { cookie: ownerCookie, json: { apps: [{ app: "delivery", level: "VIEW" }], permissions: [] } }), { ok: true });
    assert.equal((await api.call("GET", "/delivery/board", { cookie })).status, 200); // ລາຍຄົນ
    const detail = await api.json<{ groups: { name: string }[]; personalApps: { app: string }[] }>("GET", `/access/users/${userId}/access`, { cookie: ownerCookie });
    assert.equal(detail.groups[0].name, TAG);
    assert.deepEqual(detail.personalApps.map((a) => a.app), ["delivery"]);
  });

  it("ຣີເຊັດລະຫັດຜ່ານ / ບັງຄັບອອກ → session ເກົ່າ 401", async () => {
    let cookie = await cookieFor(userId, await tokenVersionOf(userId));
    assert.deepEqual(await api.json("POST", `/access/users/${userId}/password`, { cookie: ownerCookie, json: { password: "newpass99" } }), { ok: true });
    assert.equal((await api.call("GET", "/hr/employees", { cookie })).status, 401);
    cookie = await cookieFor(userId, await tokenVersionOf(userId));
    assert.equal((await api.call("GET", "/hr/employees", { cookie })).status, 200);
    assert.deepEqual(await api.json("POST", `/access/users/${userId}/force-logout`, { cookie: ownerCookie }), { ok: true });
    assert.equal((await api.call("GET", "/hr/employees", { cookie })).status, 401);
  });

  it("ບັນທຶກລົງ audit log, ລຶບຜູ້ໃຊ້ ແລະກຸ່ມສິດ", async () => {
    const logs = await api.json<{ action: string; target: string | null }[]>("GET", "/access/audit-logs", { cookie: ownerCookie });
    assert.ok(logs.some((l) => l.action === "access.role.create" && l.target === TAG));
    assert.ok(logs.some((l) => l.action === "access.password.reset" && l.target === `${TAG} user`));
    assert.deepEqual(await api.json("DELETE", `/access/users/${userId}`, { cookie: ownerCookie }), { ok: true });
    assert.deepEqual(await api.json("DELETE", `/access/roles/${roleId}`, { cookie: ownerCookie }), { ok: true });
    assert.equal((await db.query(`SELECT COUNT(*)::int AS n FROM users WHERE id = $1`, [userId])).rows[0].n, 0);
  });
});
