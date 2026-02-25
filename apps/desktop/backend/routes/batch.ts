import { PrismaClient } from '@prisma/client';
import { renderTemplate } from '../services/promptTemplate';
import { addToQueue, isRedisAvailable } from '../services/queue';
import { v4 as uuidv4 } from 'uuid';

export function registerBatchRoutes(
    register: (channel: string, handler: (...args: any[]) => Promise<any>) => void,
    prisma: PrismaClient
) {
    register('batch.start', async (projectId: string, presetId: string, settings: {
        resolution: string; aspectRatio: string; duration: number;
    }) => {
        const project = await prisma.project.findUnique({
            where: { id: projectId },
            include: { datasetItems: { orderBy: { order: 'asc' } } },
        });
        if (!project) throw new Error('Project not found');
        if (project.datasetItems.length === 0) throw new Error('No dataset items');

        const preset = await prisma.preset.findUnique({ where: { id: presetId } });
        if (!preset) throw new Error('Preset not found');

        // Get output folder from settings
        const outputFolderSetting = await prisma.setting.findUnique({ where: { key: 'outputFolder' } });
        const outputFolder = outputFolderSetting?.value || '';

        // Create batch run
        const batchRun = await prisma.batchRun.create({
            data: {
                projectId,
                presetId,
                status: 'running',
                resolution: settings.resolution,
                aspectRatio: settings.aspectRatio,
                duration: settings.duration,
                total: project.datasetItems.length,
                queued: project.datasetItems.length,
                outputFolder,
            },
        });

        // Create video jobs
        for (const item of project.datasetItems) {
            const idempotencyKey = `${batchRun.id}:${item.id}`;

            // Render prompt from template
            const { rendered: prompt } = renderTemplate(preset.template, {
                text: item.text || '',
                duration: settings.duration,
                aspect_ratio: settings.aspectRatio,
                resolution: settings.resolution,
            });

            const jobId = uuidv4();
            await prisma.videoJob.create({
                data: {
                    id: jobId,
                    batchRunId: batchRun.id,
                    datasetItemId: item.id,
                    idempotencyKey,
                    status: 'queued',
                    prompt,
                },
            });

            // Enqueue for processing
            if (isRedisAvailable()) {
                await addToQueue({ jobId });
            }
            // SQLiteQueue polls directly from DB, no explicit enqueue needed
        }

        // Send initial event
        if (process.send) {
            process.send({
                type: 'batch:status',
                data: { batchRunId: batchRun.id, status: 'running' },
            });
        }

        return batchRun;
    });

    register('batch.pause', async (batchRunId: string) => {
        await prisma.batchRun.update({
            where: { id: batchRunId },
            data: { status: 'paused' },
        });
        if (process.send) {
            process.send({ type: 'batch:status', data: { batchRunId, status: 'paused' } });
        }
    });

    register('batch.resume', async (batchRunId: string) => {
        await prisma.batchRun.update({
            where: { id: batchRunId },
            data: { status: 'running' },
        });
        if (process.send) {
            process.send({ type: 'batch:status', data: { batchRunId, status: 'running' } });
        }
    });

    register('batch.cancel', async (batchRunId: string) => {
        await prisma.videoJob.updateMany({
            where: { batchRunId, status: { in: ['queued', 'retrying'] } },
            data: { status: 'canceled' },
        });
        await prisma.batchRun.update({
            where: { id: batchRunId },
            data: { status: 'canceled' },
        });
        if (process.send) {
            process.send({ type: 'batch:status', data: { batchRunId, status: 'canceled' } });
        }
    });

    register('batch.get', async (batchRunId: string) => {
        const batch = await prisma.batchRun.findUnique({
            where: { id: batchRunId },
            include: {
                project: true,
                preset: true,
                jobs: { orderBy: { createdAt: 'asc' }, take: 200 },
            },
        });
        if (!batch) throw new Error('Batch not found');
        return batch;
    });

    register('jobs.list', async (batchRunId: string) => {
        return prisma.videoJob.findMany({
            where: { batchRunId },
            orderBy: { createdAt: 'asc' },
        });
    });
}
