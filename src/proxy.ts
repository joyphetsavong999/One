import NextAuth from "next-auth";
import authConfig from "@/core/auth/auth.config";

const { auth } = NextAuth(authConfig);

// เส้นทางที่ STAFF เข้าไม่ได้ (OWNER/ADMIN เท่านั้น)
const ADMIN_ONLY_PREFIXES = [
  "/reports",
  "/settings",
  "/purchases",
  "/suppliers",
  "/expenses",
];
// เส้นทางที่ OWNER เข้าได้คนเดียว
const OWNER_ONLY_PREFIXES = ["/users"];

export default auth((req) => {
  const { nextUrl } = req;
  const isLoggedIn = !!req.auth;
  const isLoginPage = nextUrl.pathname.startsWith("/login");

  if (!isLoggedIn && !isLoginPage) {
    return Response.redirect(new URL("/login", nextUrl));
  }
  if (isLoggedIn && isLoginPage) {
    return Response.redirect(new URL("/dashboard", nextUrl));
  }
  const role = req.auth?.user?.role;
  if (
    isLoggedIn &&
    ((role === "STAFF" &&
      ADMIN_ONLY_PREFIXES.some((p) => nextUrl.pathname.startsWith(p))) ||
      (role !== "OWNER" &&
        OWNER_ONLY_PREFIXES.some((p) => nextUrl.pathname.startsWith(p))))
  ) {
    return Response.redirect(new URL("/dashboard", nextUrl));
  }
});

export const config = {
  matcher: ["/((?!api/auth|api/logo|_next/static|_next/image|favicon.ico|manifest.webmanifest|icons|sw.js|offline.html).*)"],
};
