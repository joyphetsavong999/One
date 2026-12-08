import NextAuth from "next-auth";
import authConfig from "@/core/auth/auth.config";
import { APPS, appEntryHref, canAccessPath } from "@/core/apps";

const { auth } = NextAuth(authConfig);

// ຊັ້ນທີ 1 ຂອງການກັນສິດ: route guard ຕາມແອັບ/ເມນູ (ສິດຕໍ່ເມນູກຳນົດໃນ src/core/apps.ts)
// ຊັ້ນທີ 2: ເມນູທີ່ບໍ່ມີສິດຖືກເຊື່ອງ · ຊັ້ນທີ 3: ທຸກ server action ເອີ້ນ requireRole() ຊ້ຳ
export default auth((req) => {
  const { nextUrl } = req;
  const isLoggedIn = !!req.auth;
  const isLoginPage = nextUrl.pathname.startsWith("/login");

  if (!isLoggedIn && !isLoginPage) {
    return Response.redirect(new URL("/login", nextUrl));
  }
  if (isLoggedIn && isLoginPage) {
    return Response.redirect(new URL("/", nextUrl));
  }
  const role = req.auth?.user?.role;
  if (isLoggedIn && role && !canAccessPath(nextUrl.pathname, role)) {
    return Response.redirect(new URL("/", nextUrl));
  }
  // root ຂອງແອັບ (ເຊັ່ນ /retail) ທີ່ບໍ່ມີໜ້າຂອງຕົນເອງ → ໄປເມນູທຳອິດທີ່ເຂົ້າໄດ້ (HTTP 307)
  const app = role ? APPS.find((a) => a.href === nextUrl.pathname) : undefined;
  const entry = app && role ? appEntryHref(app, role) : undefined;
  if (entry && entry !== nextUrl.pathname) {
    return Response.redirect(new URL(entry, nextUrl));
  }
});

export const config = {
  matcher: ["/((?!api/auth|api/logo|_next/static|_next/image|favicon.ico|manifest.webmanifest|icons|sw.js|offline.html).*)"],
};
