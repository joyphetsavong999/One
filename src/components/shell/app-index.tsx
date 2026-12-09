import { notFound, redirect } from "next/navigation";
import { auth } from "@/core/auth/auth";
import { APPS, appEntryHref, type AppKey } from "@/core/apps";

/** ໜ້າ root ຂອງແອັບ (ເຊັ່ນ /retail) → ໄປເມນູທຳອິດທີ່ຜູ້ໃຊ້ເຂົ້າໄດ້ */
export async function redirectToAppEntry(key: AppKey): Promise<never> {
  const session = await auth();
  const app = APPS.find((a) => a.key === key);
  const href = app && session?.user ? appEntryHref(app, session.user.access) : undefined;
  if (!href) notFound();
  redirect(href);
}
