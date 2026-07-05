import Credentials from "next-auth/providers/credentials";
import type { NextAuthConfig, User } from "next-auth";

/**
 * Edge-compatible minimal Auth.js configuration.
 *
 * This config is used by Next.js middleware. It intentionally does NOT import
 * the Prisma adapter, bcrypt, or any Node-only modules so it can run in the
 * Edge Runtime. The credentials `authorize` callback is never invoked during
 * middleware JWT validation; the full authorization logic lives in
 * src/lib/auth.ts and runs only in API routes (Node Runtime).
 */

export type UserRole =
  | "CLIENT"
  | "OPERATOR"
  | "QA_REVIEWER"
  | "ADMIN"
  | "OUTCOME_DESIGNER"
  | "API_CONSUMER";

export const roleRoutes: Record<UserRole, string[]> = {
  CLIENT: ["/portal", "/api/portal"],
  OPERATOR: ["/operator", "/api/operator"],
  QA_REVIEWER: ["/qa", "/api/qa"],
  ADMIN: ["/admin", "/api/admin"],
  OUTCOME_DESIGNER: ["/admin/outcomes", "/api/admin/outcomes"],
  API_CONSUMER: ["/api"],
};

export const authConfig: NextAuthConfig = {
  providers: [
    Credentials({
      name: "credentials",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      authorize: async () => {
        // Middleware only validates existing JWTs; authorization happens in
        // the Node Runtime via src/lib/auth.ts.
        return null;
      },
    }),
  ],
  pages: {
    signIn: "/login",
    error: "/login",
  },
  session: { strategy: "jwt" },
  callbacks: {
    jwt: async ({ token, user }) => {
      if (user) {
        token.id = user.id;
        token.role = (user as User & { role: UserRole }).role;
      }
      return token;
    },
    session: async ({ session, token }) => {
      if (token) {
        session.user.id = token.id as string;
        session.user.role = token.role as UserRole;
      }
      return session;
    },
  },
};
