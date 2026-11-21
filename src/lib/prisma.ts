import net from "node:net";
import { PrismaClient } from "@prisma/client";
import { neonConfig } from "@neondatabase/serverless";
import { PrismaNeon } from "@prisma/adapter-neon";
import WebSocket from "ws";

neonConfig.webSocketConstructor = WebSocket;

// Node tries each DNS address (IPv6 + IPv4) for only 250ms by default. Where IPv6 is unreachable
// and the Neon region is far away (~330ms+ to connect), every attempt is cut off and the WebSocket
// fails with ETIMEDOUT, so every DB query errors. Give each address attempt more time.
if (typeof net.getDefaultAutoSelectFamilyAttemptTimeout === "function" && net.getDefaultAutoSelectFamilyAttemptTimeout() < 1000) {
  net.setDefaultAutoSelectFamilyAttemptTimeout(1000);
}

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

function createPrisma() {
  // Local Postgres (tests / offline development): the Neon WebSocket driver only talks to Neon, so use
  // Prisma's own connection (PRISMA_DATABASE_URL). Production and preview always use Neon below.
  if (/^postgres(ql)?:\/\/[^@]*@(localhost|127\.0\.0\.1)[:/]/.test(String(process.env.DATABASE_URL || ""))) {
    return new PrismaClient({ log: ["error", "warn"] });
  }
  const config = { connectionString: process.env.DATABASE_URL };
  const adapter = new PrismaNeon(config);
  return new PrismaClient({
    adapter,
    log: process.env.NODE_ENV === "production" ? ["error"] : ["error", "warn"],
  });
}

export const prisma =
  globalForPrisma.prisma ?? createPrisma();

// Cache on globalThis across all environments (including warm serverless containers in production)
// to prevent redundant client and adapter re-initialization.
globalForPrisma.prisma = prisma;

export async function closePrisma() {
  try {
    await prisma.$disconnect();
  } catch {}
}
