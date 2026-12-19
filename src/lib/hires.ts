import { Prisma, type User } from "@prisma/client";
import { prisma } from "./prisma";
import { isUnlimitedPlan, type UserPlanName } from "./plans";
import { expirePlanIfDue } from "./plan-access";
import { cacheDel } from "./cache";
import { setupPaymentDue } from "./setup-lock";

function invalidateUserQuota(userId: string) {
  cacheDel(`user:quota:${userId}`).catch(() => null);
}

export const MIN_TOPUP_RUPEES = 49;

function nextUtcMidnight(baseDate: Date) {
  const next = new Date(baseDate);
  next.setUTCDate(next.getUTCDate() + 1);
  next.setUTCHours(0, 0, 0, 0);
  return next;
}

export function getDailyHireCap(plan: UserPlanName) {
  // Starter is a subscription tier (₹99 for 7 days) intended to be effectively unlimited.
  // Keep it as a very large daily cap to avoid edge cases and keep counters numeric.
  if (isUnlimitedPlan(plan)) return Number(process.env.QUOTA_PRO_DAILY || 1000000);
  return Number(process.env.QUOTA_FREE_DAILY || 3);
}

export function getDailyFreeHires(plan: UserPlanName) {
  if (plan !== "free") return 0;
  return Number(process.env.FREE_HIRES_DAILY || 3);
}

export function hiresFromRupees(rupees: number) {
  return Math.floor(rupees);
}

// `loaded`: the user row when the caller already has it, saving a database round trip.
export async function ensureHireWindow(userId: string, loaded?: User | null) {
  const found = loaded && loaded.id === userId ? loaded : await prisma.user.findUnique({ where: { id: userId } });
  if (!found) throw new Error("User not found");
  // A timed plan that ran out goes back to the previous plan before anything is charged.
  const user = await expirePlanIfDue(found);

  const now = new Date();
  const targetCap = getDailyHireCap(user.plan);
  const shouldReset = now >= user.dailyHireResetTime;
  const clampedUsed = Math.max(0, Math.min(targetCap, user.dailyHireUsed));
  if (shouldReset || user.dailyHireCap !== targetCap) {
    invalidateUserQuota(user.id);
    return prisma.user.update({
      where: { id: user.id },
      data: {
        // Clamp in case older versions over-incremented dailyHireUsed beyond the cap.
        dailyHireUsed: shouldReset ? 0 : clampedUsed,
        dailyHireCap: targetCap,
        dailyHireResetTime: shouldReset ? nextUtcMidnight(now) : user.dailyHireResetTime,
      },
    });
  }

  // If cap is unchanged but used drifted above cap due to older bugs, clamp it.
  if (user.dailyHireUsed !== clampedUsed) {
    invalidateUserQuota(user.id);
    return prisma.user.update({
      where: { id: user.id },
      data: { dailyHireUsed: clampedUsed },
    });
  }

  return user;
}

function getRemainingDailyCap(user: {
  dailyHireUsed: number;
  dailyHireCap: number;
}) {
  return Math.max(0, user.dailyHireCap - user.dailyHireUsed);
}

function getFreeRemaining(user: {
  plan: UserPlanName;
  dailyHireUsed: number;
}) {
  const free = getDailyFreeHires(user.plan);
  return Math.max(0, free - user.dailyHireUsed);
}

export async function getWalletSummary(userId: string) {
  const user = await ensureHireWindow(userId);
  // Setup not paid yet: no free applies and no outreach bonus, only Hires in the balance.
  const paymentDue = await setupPaymentDue(user);
  const freeRemaining = paymentDue ? 0 : getFreeRemaining(user);
  // Daily cap applies only to free credits; paid Hires can be used beyond the free daily cap.
  const dailyRemaining = paymentDue ? 0 : getRemainingDailyCap(user);
  const spendable =
    isUnlimitedPlan(user.plan)
      ? 1000000
      : Math.max(0, user.hireBalance + freeRemaining);
  // WhatsApp / email outreach can also use the signup outreach bonus; applies and comments can't.
  const outreachBonus = paymentDue ? 0 : Math.max(0, user.outreachBonusHires || 0);
  return {
    user,
    paymentDue,
    freeRemaining,
    dailyRemaining,
    spendable,
    outreachBonus,
    outreachSpendable: isUnlimitedPlan(user.plan) ? spendable : spendable + outreachBonus,
  };
}

/** A unique-key clash on HireTransaction.idempotencyKey: the same credit / charge was written by a parallel request. */
function isDuplicateTxnKey(error: unknown) {
  if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== "P2002") return false;
  const target = (error.meta as { target?: unknown } | undefined)?.target;
  return Array.isArray(target) ? target.includes("idempotencyKey") : String(target || "").includes("idempotencyKey");
}

/**
 * Run a credit / refund whose ledger row has an idempotency key. Two requests for the same key at the same
 * moment (top-up verify + Razorpay webhook, a double click) both pass the "already done?" check; the second
 * then fails on the unique key and its transaction rolls back (balance untouched). Return the first one's row.
 */
async function withIdempotentTxn<T>(idempotencyKey: string | undefined, run: () => Promise<T>) {
  try {
    return await run();
  } catch (error) {
    if (!idempotencyKey || !isDuplicateTxnKey(error)) throw error;
    const existing = await prisma.hireTransaction.findUnique({ where: { idempotencyKey } });
    if (!existing) throw error;
    return existing;
  }
}

async function createTxnInTx(
  tx: Prisma.TransactionClient,
  input: {
    userId: string;
    type: "credit_purchase" | "credit_bonus" | "debit_apply" | "refund_apply" | "admin_adjustment";
    amount: number;
    balanceAfter: number;
    referenceType?: string;
    referenceId?: string;
    metadataJson?: Prisma.InputJsonValue;
    idempotencyKey?: string;
  },
) {
  return tx.hireTransaction.create({
    data: {
      userId: input.userId,
      type: input.type,
      amount: input.amount,
      balanceAfter: input.balanceAfter,
      referenceType: input.referenceType,
      referenceId: input.referenceId,
      metadataJson: input.metadataJson,
      idempotencyKey: input.idempotencyKey,
    },
  });
}

export async function creditHires(input: {
  userId: string;
  hires: number;
  referenceType: string;
  referenceId: string;
  idempotencyKey?: string;
  metadataJson?: Prisma.InputJsonValue;
}) {
  if (input.hires <= 0) throw new Error("Hires must be positive");
  const user = await ensureHireWindow(input.userId);
  return withIdempotentTxn(input.idempotencyKey, () =>
    prisma.$transaction(async (tx) => {
      if (input.idempotencyKey) {
        const existing = await tx.hireTransaction.findUnique({
          where: { idempotencyKey: input.idempotencyKey },
        });
        if (existing) return existing;
      }

      const updated = await tx.user.update({
        where: { id: user.id },
        data: {
          hireBalance: { increment: input.hires },
          hirePurchased: { increment: input.hires },
        },
      });

      return createTxnInTx(tx, {
        userId: updated.id,
        type: "credit_purchase",
        amount: input.hires,
        balanceAfter: updated.hireBalance,
        referenceType: input.referenceType,
        referenceId: input.referenceId,
        metadataJson: input.metadataJson,
        idempotencyKey: input.idempotencyKey,
      });
    })
  ).then((res) => {
    invalidateUserQuota(input.userId);
    return res;
  });
}

export async function creditBonusHires(input: {
  userId: string;
  hires: number;
  referenceType: string;
  referenceId: string;
  idempotencyKey?: string;
  metadataJson?: Prisma.InputJsonValue;
}) {
  if (input.hires <= 0) throw new Error("Hires must be positive");
  const user = await ensureHireWindow(input.userId);
  return withIdempotentTxn(input.idempotencyKey, () =>
    prisma.$transaction(async (tx) => {
      if (input.idempotencyKey) {
        const existing = await tx.hireTransaction.findUnique({
          where: { idempotencyKey: input.idempotencyKey },
        });
        if (existing) return existing;
      }

      const updated = await tx.user.update({
        where: { id: user.id },
        data: {
          hireBalance: { increment: input.hires },
        },
      });

      return createTxnInTx(tx, {
        userId: updated.id,
        type: "credit_bonus",
        amount: input.hires,
        balanceAfter: updated.hireBalance,
        referenceType: input.referenceType,
        referenceId: input.referenceId,
        metadataJson: input.metadataJson,
        idempotencyKey: input.idempotencyKey,
      });
    })
  ).then((res) => {
    invalidateUserQuota(input.userId);
    return res;
  });
}

/** Signup bonus for WhatsApp / email outreach only (outreachBonusHires, not hireBalance). */
export async function creditOutreachBonus(input: {
  userId: string;
  hires: number;
  referenceType: string;
  referenceId: string;
  idempotencyKey?: string;
  metadataJson?: Prisma.InputJsonValue;
}) {
  if (input.hires <= 0) throw new Error("Hires must be positive");
  return withIdempotentTxn(input.idempotencyKey, () =>
    prisma.$transaction(async (tx) => {
      if (input.idempotencyKey) {
        const existing = await tx.hireTransaction.findUnique({ where: { idempotencyKey: input.idempotencyKey } });
        if (existing) return existing;
      }
      const updated = await tx.user.update({
        where: { id: input.userId },
        data: { outreachBonusHires: { increment: input.hires } },
      });
      return createTxnInTx(tx, {
        userId: updated.id,
        type: "credit_bonus",
        amount: input.hires,
        balanceAfter: updated.hireBalance, // the Hires balance is unchanged: the bonus is its own bucket
        referenceType: input.referenceType,
        referenceId: input.referenceId,
        metadataJson: {
          ...(typeof input.metadataJson === "object" && input.metadataJson ? (input.metadataJson as object) : {}),
          bucket: "outreach_bonus",
          outreachBonusAfter: updated.outreachBonusHires,
        } as Prisma.InputJsonValue,
        idempotencyKey: input.idempotencyKey,
      });
    }),
  );
}

/**
 * Pay for one WhatsApp / email outreach message: the outreach bonus first, then the normal Hires
 * (consumeHiresForApplies). Starter is unlimited and never touches the bonus.
 */
export async function consumeHiresForOutreach(input: {
  userId: string;
  referenceType: string;
  referenceId: string;
  idempotencyPrefix: string;
  metadataJson?: Prisma.InputJsonValue;
}) {
  const user = await ensureHireWindow(input.userId);
  if (isUnlimitedPlan(user.plan) || (user.outreachBonusHires || 0) <= 0 || (await setupPaymentDue(user))) {
    return consumeHiresForApplies({ ...input, count: 1 });
  }
  const debitKey = `${input.idempotencyPrefix}:debit:bonus`;
  const alreadyCharged = { ok: true as const, consumed: 0, sourceBreakdown: { free: 0, paid: 0, bonus: 0 } };
  return prisma
    .$transaction(async (tx) => {
      const earlier = await tx.hireTransaction.findFirst({
        where: { idempotencyKey: { startsWith: `${input.idempotencyPrefix}:debit:` } },
        select: { id: true },
      });
      if (earlier) return alreadyCharged;
      const updated = await tx.user.updateMany({
        where: { id: user.id, outreachBonusHires: { gte: 1 } },
        data: { outreachBonusHires: { decrement: 1 }, hireSpent: { increment: 1 } },
      });
      if (updated.count === 0) return null; // spent meanwhile: pay with normal Hires below
      const after = await tx.user.findUnique({ where: { id: user.id }, select: { hireBalance: true, outreachBonusHires: true } });
      await createTxnInTx(tx, {
        userId: user.id,
        type: "debit_apply",
        amount: -1,
        balanceAfter: after?.hireBalance ?? user.hireBalance,
        referenceType: input.referenceType,
        referenceId: input.referenceId,
        metadataJson: {
          ...(typeof input.metadataJson === "object" && input.metadataJson ? (input.metadataJson as object) : {}),
          bucket: "outreach_bonus",
          outreachBonusAfter: after?.outreachBonusHires ?? 0,
        } as Prisma.InputJsonValue,
        idempotencyKey: debitKey,
      });
      return { ok: true as const, consumed: 1, sourceBreakdown: { free: 0, paid: 0, bonus: 1 } };
    })
    .catch((error) => {
      if (isDuplicateTxnKey(error)) return alreadyCharged;
      throw error;
    })
    .then((result) => {
      invalidateUserQuota(input.userId);
      return result ?? consumeHiresForApplies({ ...input, count: 1 });
    });
}

export async function adjustHiresByAdmin(input: {
  userId: string;
  delta: number;
  referenceId: string;
  metadataJson?: Prisma.InputJsonValue;
}) {
  if (!Number.isInteger(input.delta) || input.delta === 0) {
    throw new Error("Adjustment delta must be non-zero integer");
  }
  const user = await ensureHireWindow(input.userId);
  return prisma.$transaction(async (tx) => {
    const nextBalance = user.hireBalance + input.delta;
    if (nextBalance < 0) throw new Error("Insufficient Hires for this adjustment");

    const updated = await tx.user.update({
      where: { id: user.id },
      data: {
        hireBalance: nextBalance,
        hirePurchased: input.delta > 0 ? { increment: input.delta } : undefined,
      },
    });

    return createTxnInTx(tx, {
      userId: updated.id,
      type: "admin_adjustment",
      amount: input.delta,
      balanceAfter: updated.hireBalance,
      referenceType: "admin",
      referenceId: input.referenceId,
      metadataJson: input.metadataJson,
    });
  }).then((res) => {
    invalidateUserQuota(input.userId);
    return res;
  });
}

export async function consumeHiresForApplies(input: {
  userId: string;
  count: number;
  referenceType: string;
  referenceId: string;
  idempotencyPrefix: string;
  metadataJson?: Prisma.InputJsonValue;
}) {
  if (input.count <= 0) return { ok: true as const, consumed: 0, sourceBreakdown: { free: 0, paid: 0 } };

  const user = await ensureHireWindow(input.userId);
  if (isUnlimitedPlan(user.plan)) {
    await prisma.user.update({
      where: { id: user.id },
      data: {
        hireSpent: { increment: input.count },
        dailyHireUsed: { increment: input.count },
      },
    });
    return { ok: true as const, consumed: input.count, sourceBreakdown: { free: input.count, paid: 0 } };
  }

  const paymentDue = await setupPaymentDue(user);
  const freeRemaining = paymentDue ? 0 : getFreeRemaining(user);
  const paidNeeded = Math.max(0, input.count - freeRemaining);
  if (user.hireBalance < paidNeeded) {
    return { ok: false as const, reason: "INSUFFICIENT_HIRES" as const };
  }

  // The same charge already written (a repeat, or a parallel request with the same prefix): nothing more to take.
  const alreadyCharged = { ok: true as const, consumed: 0, sourceBreakdown: { free: 0, paid: 0 } };
  const debitPrefix = `${input.idempotencyPrefix}:debit:`;
  return prisma.$transaction(async (tx) => {
    const earlier = await tx.hireTransaction.findFirst({ where: { idempotencyKey: { startsWith: debitPrefix } }, select: { id: true } });
    if (earlier) return alreadyCharged;

    const refreshed = await tx.user.findUnique({ where: { id: user.id } });
    if (!refreshed) throw new Error("User not found");

    const freeNow = paymentDue ? 0 : Math.max(0, getDailyFreeHires(refreshed.plan) - refreshed.dailyHireUsed);
    const paidNow = Math.max(0, input.count - freeNow);
    if (refreshed.hireBalance < paidNow) {
      return { ok: false as const, reason: "INSUFFICIENT_HIRES" as const };
    }

    const freeConsumed = Math.min(freeNow, input.count);
    const nextBalance = refreshed.hireBalance - paidNow;

    const updated = await tx.user.updateMany({
      where: {
        id: refreshed.id,
        hireBalance: { gte: paidNow },
      },
      data: {
        hireBalance: nextBalance,
        hireSpent: { increment: input.count },
        dailyHireUsed: { increment: freeConsumed },
      },
    });

    if (updated.count === 0) {
      return { ok: false as const, reason: "INSUFFICIENT_HIRES" as const };
    }

    if (paidNow > 0) {
      await createTxnInTx(tx, {
        userId: refreshed.id,
        type: "debit_apply",
        amount: -paidNow,
        balanceAfter: nextBalance,
        referenceType: input.referenceType,
        referenceId: input.referenceId,
        metadataJson: {
          ...(typeof input.metadataJson === "object" && input.metadataJson ? (input.metadataJson as object) : {}),
          freeConsumed,
          paidConsumed: paidNow,
        } as Prisma.InputJsonValue,
        idempotencyKey: `${debitPrefix}${paidNow}`,
      });
    }

    return {
      ok: true as const,
      consumed: input.count,
      sourceBreakdown: {
        free: freeConsumed,
        paid: paidNow,
      },
    };
  })
    .then((res) => {
      if (res && "ok" in res && res.ok && res.consumed > 0) {
        invalidateUserQuota(user.id);
      }
      return res;
    })
    .catch((error) => {
    // A parallel request wrote this charge first; this one rolled back, so nothing was taken twice.
    if (isDuplicateTxnKey(error)) return alreadyCharged;
    throw error;
  });
}

export async function refundHires(input: {
  userId: string;
  count: number;
  referenceType: string;
  referenceId: string;
  idempotencyKey: string;
  metadataJson?: Prisma.InputJsonValue;
}) {
  if (input.count <= 0) return null;
  const user = await ensureHireWindow(input.userId);
  return withIdempotentTxn(input.idempotencyKey, () =>
    prisma.$transaction(async (tx) => {
      const existing = await tx.hireTransaction.findUnique({
        where: { idempotencyKey: input.idempotencyKey },
      });
      if (existing) return existing;

      const updated = await tx.user.update({
        where: { id: user.id },
        data: {
          hireBalance: { increment: input.count },
          hireSpent: { decrement: input.count },
        },
      });

      return createTxnInTx(tx, {
        userId: updated.id,
        type: "refund_apply",
        amount: input.count,
        balanceAfter: updated.hireBalance,
        referenceType: input.referenceType,
        referenceId: input.referenceId,
        metadataJson: input.metadataJson,
        idempotencyKey: input.idempotencyKey,
      });
    })
  ).then((res) => {
    invalidateUserQuota(input.userId);
    return res;
  });
}
