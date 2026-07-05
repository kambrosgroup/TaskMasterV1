import { PrismaClient } from "@/generated/prisma";
import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";
import { env, IS_PRODUCTION } from "./env";

const pool = new Pool({
  connectionString: env.DATABASE_URL,
  // Connection pooling tuned for serverless environments (Vercel).
  max: IS_PRODUCTION ? 10 : 20,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 10000,
});

const adapter = new PrismaPg(pool);

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

export const prisma = globalForPrisma.prisma ?? new PrismaClient({ adapter });

if (!IS_PRODUCTION) globalForPrisma.prisma = prisma;
