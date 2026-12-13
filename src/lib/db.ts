import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

// Live sites reach the database over a network: allow multi-step transactions more than the default 5 s.
export const db = globalForPrisma.prisma ?? new PrismaClient({ transactionOptions: { maxWait: 10_000, timeout: 20_000 } });

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = db;

/**
 * Case-insensitive "contains" filter. SQLite (development) already ignores case and has no `mode`
 * option; PostgreSQL (production) needs it. Use this for every text search.
 */
export function containsText(q: string) {
  const postgres = /^postgres/.test(process.env.DATABASE_URL ?? "");
  return { contains: q, ...(postgres ? { mode: "insensitive" } : {}) } as { contains: string };
}
