import { PrismaClient } from '@prisma/client';
import fs from 'fs';
import path from 'path';
import archiver from 'archiver';

export function registerExportRoutes(
    register: (channel: string, handler: (...args: any[]) => Promise<any>) => void,
    prisma: PrismaClient
) {
    register('exports.exportCSV', async (batchRunId: string) => {
        const batch = await prisma.batchRun.findUnique({
            where: { id: batchRunId },
            include: {
                jobs: {
                    include: { datasetItem: true },
                    orderBy: { createdAt: 'asc' },
                },
                preset: true,
            },
        });
        if (!batch) throw new Error('Batch not found');

        const headers = ['job_id', 'input', 'preset', 'resolution', 'aspect_ratio', 'duration', 'status', 'video_url', 'provider_account', 'error'];
        const rows = batch.jobs.map(job => [
            job.id,
            job.datasetItem?.text || job.datasetItem?.imagePath || '',
            batch.preset?.name || '',
            batch.resolution,
            batch.aspectRatio,
            batch.duration,
            job.status,
            job.videoUrl || '',
            job.providerAccountId || '',
            (job.error || '').replace(/,/g, ';'),
        ]);

        const csv = [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
        const outputDir = batch.outputFolder || path.join(process.env.APPDATA || process.env.HOME || '.', 'grokstudio', 'exports');
        fs.mkdirSync(outputDir, { recursive: true });

        const filePath = path.join(outputDir, `batch_${batchRunId.slice(0, 8)}_export.csv`);
        fs.writeFileSync(filePath, csv, 'utf-8');

        return { filePath };
    });

    register('exports.bulkDownload', async (batchRunId: string) => {
        const batch = await prisma.batchRun.findUnique({
            where: { id: batchRunId },
            include: {
                jobs: { where: { status: 'succeeded', videoUrl: { not: null } } },
            },
        });
        if (!batch) throw new Error('Batch not found');

        const outputDir = batch.outputFolder || path.join(process.env.APPDATA || process.env.HOME || '.', 'grokstudio', 'exports');
        fs.mkdirSync(outputDir, { recursive: true });

        // Create ZIP
        const zipPath = path.join(outputDir, `batch_${batchRunId.slice(0, 8)}_videos.zip`);
        const output = fs.createWriteStream(zipPath);
        const archive = archiver('zip', { zlib: { level: 5 } });

        return new Promise((resolve, reject) => {
            output.on('close', () => resolve({ folderPath: zipPath }));
            archive.on('error', reject);
            archive.pipe(output);

            for (const job of batch.jobs) {
                if (job.videoUrl) {
                    // If video was downloaded locally
                    if (fs.existsSync(job.videoUrl)) {
                        archive.file(job.videoUrl, { name: path.basename(job.videoUrl) });
                    } else {
                        // Add a text reference for remote URLs
                        archive.append(job.videoUrl, { name: `${job.id.slice(0, 8)}_url.txt` });
                    }
                }
            }

            archive.finalize();
        });
    });
}
