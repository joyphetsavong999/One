"use client";

import { createContext, useContext } from "react";
import { useRouter } from "next/navigation";
import {
  DEFAULT_LANG,
  LANG_COOKIE,
  dicts,
  type Dict,
  type Lang,
} from "./config";

const I18nContext = createContext<Lang>(DEFAULT_LANG);

export function I18nProvider({
  lang,
  children,
}: {
  lang: Lang;
  children: React.ReactNode;
}) {
  return <I18nContext.Provider value={lang}>{children}</I18nContext.Provider>;
}

export function useLang(): Lang {
  return useContext(I18nContext);
}

/** ດຶງພຈະນານຸກົມຕາມພາສາປັດຈຸບັນ — ໃຊ້ແທນ import { t } ໃນ client components */
export function useT(): Dict {
  return dicts[useContext(I18nContext)];
}

/** ປ່ຽນພາສາ: ຂຽນ cookie ແລ້ວ refresh ໃຫ້ server components ແປໃໝ่ */
export function useSetLang() {
  const router = useRouter();
  return (lang: Lang) => {
    document.cookie = `${LANG_COOKIE}=${lang}; path=/; max-age=31536000; samesite=lax`;
    router.refresh();
  };
}
