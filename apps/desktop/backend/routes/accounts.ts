import { PrismaClient } from '@prisma/client';

export function registerAccountRoutes(
    register: (channel: string, handler: (...args: any[]) => Promise<any>) => void,
    prisma: PrismaClient
) {
    register('accounts.list', async () => {
        const accounts = await prisma.providerAccount.findMany({
            orderBy: { createdAt: 'desc' },
        });
        // Never return tokens — only metadata
        return accounts.map(a => ({
            id: a.id,
            label: a.label,
            providerName: a.providerName,
            providerUserId: a.providerUserId,
            status: a.status,
            scopes: a.scopes,
            concurrencyLimit: a.concurrencyLimit,
            rateLimit: a.rateLimit,
            createdAt: a.createdAt.toISOString(),
        }));
    });
}
