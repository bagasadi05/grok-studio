// ─── Prompt Template Engine ────────────────────────────
// Renders preset templates with variable substitution

interface TemplateContext {
    text?: string;
    duration?: number;
    aspect_ratio?: string;
    resolution?: string;
    [key: string]: any;
}

export function renderTemplate(template: string, context: TemplateContext): {
    rendered: string;
    warnings: string[];
} {
    const warnings: string[] = [];
    let rendered = template;

    // Find all {{variable}} placeholders
    const placeholders = template.match(/\{\{(\w+)\}\}/g) || [];
    const uniqueVars = [...new Set(placeholders.map(p => p.replace(/[{}]/g, '')))];

    for (const varName of uniqueVars) {
        const value = context[varName];
        if (value === undefined || value === null || value === '') {
            warnings.push(`Missing variable: {{${varName}}}`);
            // Leave placeholder as-is for visibility
        } else {
            // Escape any potentially harmful content
            const safeValue = String(value).replace(/[<>]/g, '');
            rendered = rendered.replace(new RegExp(`\\{\\{${varName}\\}\\}`, 'g'), safeValue);
        }
    }

    return { rendered, warnings };
}

// ─── Default Presets ───────────────────────────────────
export const DEFAULT_PRESETS = [
    {
        name: 'UGC Testimonial',
        template: 'A person speaking directly to camera giving a genuine testimonial about {{text}}. Natural lighting, casual setting, authentic feel. Duration: {{duration}} seconds.',
        description: 'User-generated content style testimonial video',
    },
    {
        name: 'Product Showcase',
        template: 'Elegant product showcase of {{text}}. Smooth camera movement, studio lighting, white background, premium feel. Aspect ratio {{aspect_ratio}}, {{resolution}} quality.',
        description: 'Clean product demonstration with studio lighting',
    },
    {
        name: 'TikTok Outfit Check',
        template: 'Trendy outfit transition video featuring {{text}}. Quick cuts, energetic music vibe, vertical format. Gen-Z aesthetic, bold colors.',
        description: 'Viral TikTok-style outfit transition',
    },
    {
        name: 'Cinematic B-roll',
        template: 'Cinematic B-roll footage of {{text}}. Slow motion, dramatic lighting, shallow depth of field, film grain. {{resolution}} {{aspect_ratio}}.',
        description: 'High-quality cinematic supplemental footage',
    },
    {
        name: 'Minimal Clean Promo',
        template: 'Minimalist promotional video for {{text}}. Clean white space, subtle animations, modern typography overlay. Professional and sleek.',
        description: 'Clean, modern promotional content',
    },
    {
        name: 'SMS Story',
        template: 'Text message conversation animation about {{text}}. Phone screen mockup, typing indicators, message bubbles appearing one by one. Vertical format, modern UI.',
        description: 'Animated text message conversation',
    },
];

export function validateTemplate(template: string): { valid: boolean; variables: string[]; errors: string[] } {
    const errors: string[] = [];
    const variables: string[] = [];

    // Find all variables
    const matches = template.match(/\{\{(\w+)\}\}/g) || [];
    for (const match of matches) {
        const varName = match.replace(/[{}]/g, '');
        if (!variables.includes(varName)) variables.push(varName);
    }

    // Check for unclosed braces
    const openCount = (template.match(/\{\{/g) || []).length;
    const closeCount = (template.match(/\}\}/g) || []).length;
    if (openCount !== closeCount) {
        errors.push('Mismatched template braces');
    }

    if (template.trim().length === 0) {
        errors.push('Template cannot be empty');
    }

    return { valid: errors.length === 0, variables, errors };
}
