import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { UserRole } from "@/generated/prisma";

const roleRoutes: Record<UserRole, string[]> = {
  [UserRole.CLIENT]: ["/portal", "/api/portal"],
  [UserRole.OPERATOR]: ["/operator", "/api/operator"],
  [UserRole.QA_REVIEWER]: ["/qa", "/api/qa"],
  [UserRole.ADMIN]: ["/admin", "/api/admin"],
  [UserRole.OUTCOME_DESIGNER]: ["/admin/outcomes", "/api/admin/outcomes"],
  [UserRole.API_CONSUMER]: ["/api"],
};

export default auth((req) => {
  const { nextUrl } = req;
  const isLoggedIn = !!req.auth;
  const userRole = req.auth?.user?.role;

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
