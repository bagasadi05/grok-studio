import { app } from 'electron';

// ─── Custom Protocol: grokstudio:// ───────────────────
// Used for OAuth PKCE callback deep links

let deepLinkCallback: ((url: string) => void) | null = null;

export function registerProtocol() {
    if (process.defaultApp) {
        // Dev mode: register protocol for current executable
        if (process.argv.length >= 2) {
            app.setAsDefaultProtocolClient('grokstudio', process.execPath, [
                path.resolve(process.argv[1]),
            ]);
        }
    } else {
        app.setAsDefaultProtocolClient('grokstudio');
    }
}

export function setupDeepLinkHandler(handler: (url: string) => void) {
    deepLinkCallback = handler;

    // Windows: check launch args for deep link
    if (process.platform === 'win32') {
        const url = process.argv.find(arg => arg.startsWith('grokstudio://'));
        if (url) {
            // Small delay to ensure window is ready
            setTimeout(() => handler(url), 500);
        }
    }
}

// Need this import for path.resolve
import path from 'path';
