// ເຄື່ອງມືຮ່ວມຂອງ e2e api: ແລ່ນ api ແທ້ (dist/main.js) + cookie ຂອງ Auth.js + DB one_dev
import { spawn, type ChildProcess } from "node:child_process";
import path from "node:path";
import { config } from "dotenv";
import pg from "pg";
import { encode } from "@auth/core/jwt";

export const ROOT = path.resolve(import.meta.dirname, "../..");
config({ path: path.join(ROOT, ".env"), quiet: true });
const DB_URL = process.env.DATABASE_URL ?? "";
if (!/(127\.0\.0\.1|localhost):5433\/one_dev/.test(DB_URL)) {
  throw new Error("e2e ແລ່ນໄດ້ສະເພາະຖານຂໍ້ມູນ one_dev ເທົ່ານັ້ນ");
}

export const COOKIE = "authjs.session-token";

export function newDb() {
  return new pg.Client({ connectionString: DB_URL });
}

/** cookie session ຄືກັບທີ່ Auth.js ຂອງ web ອອກໃຫ້ */
export async function cookieFor(id: string, tokenVersion = 0) {
  const token = await encode({ token: { sub: id, id, tokenVersion }, secret: process.env.AUTH_SECRET!, salt: COOKIE });
  return `${COOKIE}=${token}`;
}

export type Api = {
  base: string;
  call: (method: string, p: string, opts?: { cookie?: string; json?: unknown; form?: FormData }) => Promise<Response>;
  /** ເອີ້ນແລ້ວອ່ານ JSON */
  json: <T = { ok: boolean; error?: string }>(method: string, p: string, opts?: { cookie?: string; json?: unknown }) => Promise<T>;
  stop: () => void;
};

/** ແລ່ນ api ທີ່ build ແລ້ວ ໃນ port ແຍກ ແລະລໍຖ້າຈົນ /health ຕອບ */
export async function startApi(port: number): Promise<Api> {
  const base = `http://127.0.0.1:${port}`;
  const proc: ChildProcess = spawn(process.execPath, [path.join(ROOT, "api/dist/main.js")], {
    env: { ...process.env, API_PORT: String(port) },
    stdio: ["ignore", "ignore", "inherit"],
  });
  const call: Api["call"] = (method, p, opts = {}) => {
    const headers: Record<string, string> = {};
    if (opts.cookie) headers.cookie = opts.cookie;
    let body: BodyInit | undefined;
    if (opts.json !== undefined) {
      headers["content-type"] = "application/json";
      body = JSON.stringify(opts.json);
    } else if (opts.form) body = opts.form;
    return fetch(`${base}${p}`, { method, headers, body });
  };
  for (let i = 0; i < 50; i++) {
    try {
      if ((await fetch(`${base}/health`)).ok) {
        return {
          base,
          call,
          json: async (method, p, opts) => (await (await call(method, p, opts)).json()) as never,
          stop: () => proc.kill(),
        };
      }
    } catch {
      /* ຍັງບໍ່ພ້ອມ */
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  proc.kill();
  throw new Error("api ບໍ່ເລີ່ມ");
}

/** id ຂອງເຈົ້າຂອງຮ້ານ (E-000) */
export async function ownerOf(db: pg.Client) {
  const r = await db.query(`SELECT u.id, u."tokenVersion" FROM users u JOIN employees e ON e.id = u."employeeId" WHERE e.code = 'E-000'`);
  return { id: r.rows[0].id as string, tokenVersion: r.rows[0].tokenVersion as number };
}
