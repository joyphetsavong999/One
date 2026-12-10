import "server-only";
import { cookies } from "next/headers";

// BFF: server ຂອງ Next ເອີ້ນ NestJS (api/) ໃນເຄື່ອງດຽວກັນ ໂດຍສົ່ງ cookie session ຂອງຜູ້ໃຊ້ຕໍ່.
// api ກວດ login + ສິດເອງ (ອ່ານຈາກ DB ທຸກ request).
export const API_URL = process.env.API_URL ?? "http://127.0.0.1:4000";

/** ຄືກັບ requireApp() ເດີມ: ບໍ່ໄດ້ login / ບໍ່ມີສິດ → throw */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string
  ) {
    super(message);
  }
}

async function cookieHeader(): Promise<string> {
  const jar = await cookies();
  return jar
    .getAll()
    .map((c) => `${c.name}=${encodeURIComponent(c.value)}`)
    .join("; ");
}

/** ເອີ້ນ api: 401/403 → throw (ຄື guard ເດີມ), error ອື່ນ → throw ApiError */
export async function apiFetch(path: string, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers);
  headers.set("cookie", await cookieHeader());
  const res = await fetch(`${API_URL}${path}`, { ...init, headers, cache: "no-store" });
  if (res.status === 401) throw new ApiError(401, "UNAUTHORIZED");
  if (res.status === 403) throw new ApiError(403, "FORBIDDEN");
  return res;
}

async function json<T>(res: Response): Promise<T> {
  if (!res.ok) throw new ApiError(res.status, `API ${res.status}`);
  return (await res.json()) as T;
}

export async function apiGet<T>(path: string): Promise<T> {
  return json<T>(await apiFetch(path));
}

export async function apiSend<T>(method: "POST" | "PUT" | "DELETE", path: string, body?: unknown): Promise<T> {
  return json<T>(
    await apiFetch(path, {
      method,
      headers: body === undefined ? undefined : { "content-type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  );
}

/** multipart (ເຊັ່ນ ຮູບຫຼັກຖານ) — 413 = ໄຟລ໌ໃຫຍ່ເກີນ */
export async function apiForm<T>(path: string, form: FormData): Promise<T | { ok: false; error: "TOO_LARGE" }> {
  const res = await apiFetch(path, { method: "POST", body: form });
  if (res.status === 413) return { ok: false, error: "TOO_LARGE" };
  return json<T>(res);
}
