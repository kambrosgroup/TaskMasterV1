import NextAuth from "next-auth";
import { NextResponse } from "next/server";
import { authConfig, roleRoutes, type UserRole } from "@/lib/auth.config";

const { auth } = NextAuth(authConfig);

export default auth((req) => {
  const { nextUrl } = req;
  const isLoggedIn = !!req.auth?.user?.id;
  const userRole = req.auth?.user?.role as UserRole | undefined;

  const isAuthPage = nextUrl.pathname.startsWith("/login") || nextUrl.pathname === "/";
  const isApiAuthRoute = nextUrl.pathname.startsWith("/api/auth");

  if (isApiAuthRoute) {
    return NextResponse.next();
  }

  if (!isLoggedIn && !isAuthPage) {
    return NextResponse.redirect(new URL("/login", nextUrl));
  }

  if (isLoggedIn && isAuthPage) {
    return NextResponse.redirect(new URL("/dashboard", nextUrl));
  }

  // Role-based access check for protected routes
  if (isLoggedIn && userRole) {
    const allowedPaths = roleRoutes[userRole] || [];
    const hasAccess = allowedPaths.some((path) => nextUrl.pathname.startsWith(path));

    if (!hasAccess && nextUrl.pathname !== "/dashboard" && nextUrl.pathname !== "/api/user") {
      return NextResponse.redirect(new URL("/dashboard", nextUrl));
    }
  }

  return NextResponse.next();
});

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|public).*)"],
};
