import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

// ─── Account Selector ─────────────────────────────────
// Picks the best account for the next job: least-busy, within rate limit, healthy

interface AccountUsage {
    activeJobs: number;
    requestsThisMinute: number;
    minuteWindowStart: number;
}

const accountUsage = new Map<string, AccountUsage>();

function getUsage(accountId: string, rateLimit: number): AccountUsage {
    let usage = accountUsage.get(accountId);
    const now = Date.now();

    if (!usage) {
        usage = { activeJobs: 0, requestsThisMinute: 0, minuteWindowStart: now };
        accountUsage.set(accountId, usage);
    }

    // Reset window if minute has elapsed
    if (now - usage.minuteWindowStart > 60000) {
        usage.requestsThisMinute = 0;
        usage.minuteWindowStart = now;
    }

    return usage;
}

export async function selectAccount(): Promise<{ accountId: string; available: boolean }> {
    const accounts = await prisma.providerAccount.findMany({
        where: {
            status: 'connected',
            OR: [
                { cooldownUntil: null },
                { cooldownUntil: { lt: new Date() } },
            ],
        },
        orderBy: { createdAt: 'asc' },
    });

    if (accounts.length === 0) {
        return { accountId: '', available: false };
    }

    // Score each account: lower is better
    let bestAccount = accounts[0];
    let bestScore = Infinity;

    for (const account of accounts) {
        const usage = getUsage(account.id, account.rateLimit);

        // Skip if at concurrency limit
        if (usage.activeJobs >= account.concurrencyLimit) continue;
        // Skip if at rate limit
        if (usage.requestsThisMinute >= account.rateLimit) continue;

        // Score: prefer least busy
        const score = usage.activeJobs * 100 + usage.requestsThisMinute;
        if (score < bestScore) {
            bestScore = score;
            bestAccount = account;
        }
    }

    if (bestScore === Infinity) {
        return { accountId: '', available: false };
    }

    return { accountId: bestAccount.id, available: true };
}

export function acquireSlot(accountId: string): void {
    const usage = getUsage(accountId, 0);
    usage.activeJobs++;
    usage.requestsThisMinute++;
}

export function releaseSlot(accountId: string): void {
    const usage = accountUsage.get(accountId);
    if (usage) {
        usage.activeJobs = Math.max(0, usage.activeJobs - 1);
    }
}

export async function setCooldown(accountId: string, durationMs = 5 * 60 * 1000): Promise<void> {
    const cooldownUntil = new Date(Date.now() + durationMs);
    await prisma.providerAccount.update({
        where: { id: accountId },
        data: { cooldownUntil, lastErrorAt: new Date() },
    });
}

export function resetUsage() {
    accountUsage.clear();
}
