import { cookies } from "next/headers";
import { DEFAULT_LANG, LANG_COOKIE, dicts, isLang, type Dict, type Lang } from "./config";

/** ອ່ານພາສາຈາກ cookie (server components / actions) */
export async function getLang(): Promise<Lang> {
  const store = await cookies();
  const v = store.get(LANG_COOKIE)?.value;
  return isLang(v) ? v : DEFAULT_LANG;
}

export async function getT(): Promise<Dict> {
  return dicts[await getLang()];
}
