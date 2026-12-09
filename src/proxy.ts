import { auth } from "@/core/auth/auth";
import { APPS, appEntryHref, canAccessPath } from "@/core/apps";

// ຊັ້ນທີ 1 ຂອງການກັນສິດ: route guard ຕາມແອັບ/ເມນູ (ລະດັບສິດຕໍ່ເມນູກຳນົດໃນ src/core/apps.ts).
// proxy ຂອງ Next 16 ແລ່ນເທິງ Node.js → auth() ອ່ານສິດໃໝ່ຈາກ DB ທຸກ request.
// ຊັ້ນທີ 2: ເມນູທີ່ບໍ່ມີສິດຖືກເຊື່ອງ · ຊັ້ນທີ 3: ທຸກ server action ກວດ requireApp() ຊ້ຳ
export default auth((req) => {
  const { nextUrl } = req;
  const user = req.auth?.user;
  const isLoginPage = nextUrl.pathname.startsWith("/login");

  if (!user && !isLoginPage) {
    return Response.redirect(new URL("/login", nextUrl));
  }
  if (user && isLoginPage) {
    return Response.redirect(new URL("/", nextUrl));
  }
  if (!user) return;

  if (!canAccessPath(nextUrl.pathname, user.access)) {
    return Response.redirect(new URL("/", nextUrl));
  }
  // root ຂອງແອັບ (ເຊັ່ນ /retail) ທີ່ບໍ່ມີໜ້າຂອງຕົນເອງ → ໄປເມນູທຳອິດທີ່ເຂົ້າໄດ້
  const app = APPS.find((a) => a.href === nextUrl.pathname);
  const entry = app ? appEntryHref(app, user.access) : undefined;
  if (entry && entry !== nextUrl.pathname) {
    return Response.redirect(new URL(entry, nextUrl));
  }
});

export const config = {
  matcher: ["/((?!api/auth|api/logo|_next/static|_next/image|favicon.ico|manifest.webmanifest|icons|sw.js|offline.html).*)"],
};
