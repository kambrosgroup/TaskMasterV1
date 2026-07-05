import NextAuth from "next-auth";
import { NextResponse } from "next/server";
import { authConfig, roleRoutes, type UserRole } from "@/lib/auth.config";
import { applySecurityHeaders } from "@/lib/security";

const { auth } = NextAuth(authConfig);

export default auth((req) => {
  const { nextUrl } = req;
  const isLoggedIn = !!req.auth?.user?.id;
  const userRole = req.auth?.user?.role as UserRole | undefined;

  const isAuthPage = nextUrl.pathname.startsWith("/login") || nextUrl.pathname === "/";
  const isApiAuthRoute = nextUrl.pathname.startsWith("/api/auth");
  const isHealthRoute = nextUrl.pathname === "/api/health";

  if (isApiAuthRoute || isHealthRoute) {
    return applySecurityHeaders(NextResponse.next());
  }

  let response: NextResponse;

  if (!isLoggedIn && !isAuthPage) {
    response = NextResponse.redirect(new URL("/login", nextUrl));
  } else if (isLoggedIn && isAuthPage) {
    response = NextResponse.redirect(new URL("/dashboard", nextUrl));
  } else if (isLoggedIn && userRole) {
    // Role-based access check for protected routes
    const allowedPaths = roleRoutes[userRole] || [];
    const hasAccess = allowedPaths.some((path) => nextUrl.pathname.startsWith(path));

    if (!hasAccess && nextUrl.pathname !== "/dashboard" && nextUrl.pathname !== "/api/user") {
      response = NextResponse.redirect(new URL("/dashboard", nextUrl));
    } else {
      response = NextResponse.next();
    }
  } else {
    response = NextResponse.next();
  }

  return applySecurityHeaders(response);
});

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|public).*)"],
};
