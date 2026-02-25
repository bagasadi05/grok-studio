// ─── Token Vault ───────────────────────────────────────
// Refresh tokens: OS Keychain via Keytar
// Access tokens: in-memory cache with auto-expiry

const KEYTAR_SERVICE = 'grokstudio';

// In-memory access token cache
interface CachedToken {
    accessToken: string;
    expiresAt: number; // epoch ms
}

const tokenCache = new Map<string, CachedToken>();

// ─── Keytar (Refresh Tokens) ──────────────────────────
// Dynamic import for keytar to handle environments where it's not available
let keytarModule: any = null;

async function getKeytar() {
    if (!keytarModule) {
        try {
            keytarModule = await import('keytar');
        } catch {
            console.warn('[TokenVault] Keytar not available, using fallback storage');
            keytarModule = createFallbackKeytar();
        }
    }
    return keytarModule;
}

// Fallback using encrypted file storage when Keytar unavailable
function createFallbackKeytar() {
    const crypto = require('crypto');
    const fs = require('fs');
    const path = require('path');

    const storeFile = path.join(
        process.env.APPDATA || process.env.HOME || '.',
        '.grokstudio-tokens.enc'
    );
    const key = crypto.scryptSync(KEYTAR_SERVICE + process.env.USER, 'salt', 32);

    function encrypt(text: string): string {
        const iv = crypto.randomBytes(16);
        const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
        let encrypted = cipher.update(text, 'utf8', 'hex');
        encrypted += cipher.final('hex');
        const tag = cipher.getAuthTag().toString('hex');
        return `${iv.toString('hex')}:${tag}:${encrypted}`;
    }

    function decrypt(data: string): string {
        const [ivHex, tagHex, encrypted] = data.split(':');
        const iv = Buffer.from(ivHex, 'hex');
        const tag = Buffer.from(tagHex, 'hex');
        const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
        decipher.setAuthTag(tag);
        let decrypted = decipher.update(encrypted, 'hex', 'utf8');
        decrypted += decipher.final('utf8');
        return decrypted;
    }

    function loadStore(): Record<string, string> {
        try {
            if (fs.existsSync(storeFile)) {
                const raw = fs.readFileSync(storeFile, 'utf8');
                return JSON.parse(decrypt(raw));
            }
        } catch {
            // Corrupted file, start fresh
        }
        return {};
    }

    function saveStore(store: Record<string, string>) {
        fs.writeFileSync(storeFile, encrypt(JSON.stringify(store)));
    }

    return {
        default: {
            setPassword: async (service: string, account: string, password: string) => {
                const store = loadStore();
                store[`${service}:${account}`] = password;
                saveStore(store);
            },
            getPassword: async (service: string, account: string) => {
                const store = loadStore();
                return store[`${service}:${account}`] || null;
            },
            deletePassword: async (service: string, account: string) => {
                const store = loadStore();
                delete store[`${service}:${account}`];
                saveStore(store);
                return true;
            },
        },
    };
}

// ─── Refresh Token Operations ─────────────────────────
export async function storeRefreshToken(accountId: string, token: string): Promise<void> {
    const keytar = await getKeytar();
    const kt = keytar.default || keytar;
    await kt.setPassword(KEYTAR_SERVICE, accountId, token);
}

export async function getRefreshToken(accountId: string): Promise<string | null> {
    const keytar = await getKeytar();
    const kt = keytar.default || keytar;
    return kt.getPassword(KEYTAR_SERVICE, accountId);
}

export async function deleteRefreshToken(accountId: string): Promise<void> {
    const keytar = await getKeytar();
    const kt = keytar.default || keytar;
    await kt.deletePassword(KEYTAR_SERVICE, accountId);
}

// ─── Access Token Cache ───────────────────────────────
export function cacheAccessToken(accountId: string, token: string, expiresIn: number): void {
    // Cache with 60s safety margin
    tokenCache.set(accountId, {
        accessToken: token,
        expiresAt: Date.now() + (expiresIn - 60) * 1000,
    });
}

export function getCachedAccessToken(accountId: string): string | null {
    const cached = tokenCache.get(accountId);
    if (!cached) return null;
    if (Date.now() >= cached.expiresAt) {
        tokenCache.delete(accountId);
        return null;
    }
    return cached.accessToken;
}

export function clearAccessToken(accountId: string): void {
    tokenCache.delete(accountId);
}

// ─── Auto-Refresh Timer ───────────────────────────────
const refreshTimers = new Map<string, NodeJS.Timeout>();

export function scheduleAutoRefresh(
    accountId: string,
    expiresIn: number,
    refreshFn: (accountId: string) => Promise<string>
) {
    // Cancel existing timer
    const existing = refreshTimers.get(accountId);
    if (existing) clearTimeout(existing);

    // Refresh 60s before expiry
    const delay = Math.max((expiresIn - 60) * 1000, 5000);
    const timer = setTimeout(async () => {
        try {
            await refreshFn(accountId);
        } catch (err) {
            console.error(`[TokenVault] Auto-refresh failed for ${accountId}:`, err);
        }
    }, delay);

    refreshTimers.set(accountId, timer);
}

export function cancelAutoRefresh(accountId: string) {
    const timer = refreshTimers.get(accountId);
    if (timer) {
        clearTimeout(timer);
        refreshTimers.delete(accountId);
    }
}
