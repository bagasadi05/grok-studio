import { PrismaClient } from '@prisma/client';

export function registerProjectRoutes(
    register: (channel: string, handler: (...args: any[]) => Promise<any>) => void,
    prisma: PrismaClient
) {
    register('projects.create', async (data: { name: string; mode: string }) => {
        return prisma.project.create({
            data: { name: data.name, mode: data.mode },
        });
    });

    register('projects.list', async () => {
        const projects = await prisma.project.findMany({
            include: { _count: { select: { datasetItems: true, batchRuns: true } } },
            orderBy: { createdAt: 'desc' },
        });
        return projects.map(p => ({
            id: p.id,
            name: p.name,
            mode: p.mode,
            datasetCount: p._count.datasetItems,
            batchCount: p._count.batchRuns,
            createdAt: p.createdAt.toISOString(),
        }));
    });

    register('projects.get', async (id: string) => {
        const project = await prisma.project.findUnique({
            where: { id },
            include: {
                datasetItems: { orderBy: { order: 'asc' } },
                batchRuns: { orderBy: { createdAt: 'desc' }, take: 20 },
            },
        });
        if (!project) throw new Error('Project not found');
        return project;
    });
}
