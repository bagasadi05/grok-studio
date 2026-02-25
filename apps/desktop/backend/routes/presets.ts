import { PrismaClient } from '@prisma/client';
import { validateTemplate } from '../services/promptTemplate';

export function registerPresetRoutes(
    register: (channel: string, handler: (...args: any[]) => Promise<any>) => void,
    prisma: PrismaClient
) {
    register('presets.list', async () => {
        return prisma.preset.findMany({ orderBy: [{ isDefault: 'desc' }, { name: 'asc' }] });
    });

    register('presets.create', async (data: { name: string; template: string; description?: string }) => {
        const validation = validateTemplate(data.template);
        if (!validation.valid) {
            throw new Error(`Invalid template: ${validation.errors.join(', ')}`);
        }

        return prisma.preset.create({
            data: {
                name: data.name,
                template: data.template,
                description: data.description || '',
                isDefault: false,
            },
        });
    });

    register('presets.update', async (id: string, data: Partial<{ name: string; template: string; description: string }>) => {
        if (data.template) {
            const validation = validateTemplate(data.template);
            if (!validation.valid) {
                throw new Error(`Invalid template: ${validation.errors.join(', ')}`);
            }
        }

        return prisma.preset.update({ where: { id }, data });
    });
}
