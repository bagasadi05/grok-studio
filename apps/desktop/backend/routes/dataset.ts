import { PrismaClient } from '@prisma/client';
import fs from 'fs';
import path from 'path';

export function registerDatasetRoutes(
    register: (channel: string, handler: (...args: any[]) => Promise<any>) => void,
    prisma: PrismaClient
) {
    register('dataset.pasteText', async (projectId: string, lines: string[]) => {
        // Validate
        const validLines = lines
            .map(l => l.trim())
            .filter(l => l.length > 0)
            .filter((l, i, arr) => arr.indexOf(l) === i); // deduplicate

        const existing = await prisma.datasetItem.count({ where: { projectId } });

        const items = [];
        for (let i = 0; i < validLines.length; i++) {
            const item = await prisma.datasetItem.create({
                data: {
                    projectId,
                    type: 'text',
                    text: validLines[i],
                    order: existing + i,
                },
            });
            items.push(item);
        }
        return items;
    });

    register('dataset.importCSV', async (projectId: string, filePaths: string[]) => {
        if (!filePaths || filePaths.length === 0) return [];

        const content = fs.readFileSync(filePaths[0], 'utf-8');
        const lines = content.split('\n')
            .map(l => l.trim())
            .filter(l => l.length > 0 && !l.startsWith('#'));

        // Detect CSV (comma-separated) — use first column
        const rows = lines.map(l => {
            const parts = l.split(',');
            return parts[0].replace(/^["']|["']$/g, '').trim();
        }).filter(Boolean);

        const existing = await prisma.datasetItem.count({ where: { projectId } });
        const items = [];

        for (let i = 0; i < rows.length; i++) {
            const item = await prisma.datasetItem.create({
                data: {
                    projectId,
                    type: 'text',
                    text: rows[i],
                    order: existing + i,
                },
            });
            items.push(item);
        }
        return items;
    });

    register('dataset.importImages', async (projectId: string, filePaths: string[]) => {
        if (!filePaths || filePaths.length === 0) return [];

        const existing = await prisma.datasetItem.count({ where: { projectId } });
        const items = [];

        for (let i = 0; i < filePaths.length; i++) {
            const filePath = filePaths[i];
            if (!fs.existsSync(filePath)) continue;

            // Copy to app storage
            const appStorageDir = path.join(
                process.env.APPDATA || process.env.HOME || '.',
                'grokstudio', 'images'
            );
            fs.mkdirSync(appStorageDir, { recursive: true });

            const destPath = path.join(appStorageDir, `${Date.now()}_${path.basename(filePath)}`);
            fs.copyFileSync(filePath, destPath);

            const item = await prisma.datasetItem.create({
                data: {
                    projectId,
                    type: 'image',
                    imagePath: destPath,
                    text: path.basename(filePath, path.extname(filePath)), // filename as label
                    order: existing + i,
                },
            });
            items.push(item);
        }
        return items;
    });

    register('dataset.list', async (projectId: string) => {
        return prisma.datasetItem.findMany({
            where: { projectId },
            orderBy: { order: 'asc' },
        });
    });
}
