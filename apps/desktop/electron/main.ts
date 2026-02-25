import { app, BrowserWindow, ipcMain, dialog, shell, session } from 'electron';
import path from 'path';
import { registerProtocol, setupDeepLinkHandler } from './protocol';
import { spawnBackend, stopBackend, sendToBackend, onBackendMessage } from './childProcess';

let mainWindow: BrowserWindow | null = null;
let loginWindow: BrowserWindow | null = null;
const isDev = !app.isPackaged;

// ─── Single Instance Lock ─────────────────────────────
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
    app.quit();
}

app.on('second-instance', (_event, argv) => {
    const url = argv.find(a => a.startsWith('grokstudio://'));
    if (url) handleDeepLink(url);
    if (mainWindow) {
        if (mainWindow.isMinimized()) mainWindow.restore();
        mainWindow.focus();
    }
});

// ─── Window Creation ──────────────────────────────────
function createWindow() {
    mainWindow = new BrowserWindow({
        width: 1400,
        height: 900,
        minWidth: 1000,
        minHeight: 700,
        title: 'Grok Studio Desktop',
        backgroundColor: '#0a0a0f',
        webPreferences: {
            preload: path.join(__dirname, 'preload.js'),
            contextIsolation: true,
            nodeIntegration: false,
            sandbox: true,
        },
    });

    if (isDev) {
        mainWindow.loadURL('http://localhost:5173');
        mainWindow.webContents.openDevTools();
    } else {
        mainWindow.loadFile(path.join(__dirname, '..', 'apps', 'desktop', 'renderer', 'dist', 'index.html'));
    }

    mainWindow.on('closed', () => { mainWindow = null; });
}

// ─── Deep Link Handler ────────────────────────────────
function handleDeepLink(url: string) {
    const parsed = new URL(url);
    if (parsed.pathname === '/auth/callback' || parsed.host === 'auth') {
        const code = parsed.searchParams.get('code');
        const state = parsed.searchParams.get('state');
        if (code && state) {
            sendToBackend({ type: 'auth:callback', data: { code, state } });
        }
    }
}

// ─── Grok Web Login (BrowserWindow) ───────────────────
function openGrokLoginWindow(): Promise<any> {
    return new Promise((resolve, reject) => {
        if (loginWindow) {
            loginWindow.focus();
            return reject(new Error('Login window already open'));
        }

        // Use a persistent partition so session persists between logins
        const loginSession = session.fromPartition('persist:grok-login');

        loginWindow = new BrowserWindow({
            width: 500,
            height: 700,
            parent: mainWindow || undefined,
            modal: true,
            title: 'Sign in to Grok',
            backgroundColor: '#0a0a0f',
            webPreferences: {
                session: loginSession,
                contextIsolation: true,
                nodeIntegration: false,
            },
        });

        loginWindow.setMenuBarVisibility(false);
        loginWindow.loadURL('https://accounts.x.ai/sign-in?redirect=grok-com');

        let resolved = false;

        // Helper to extract cookies + auth headers
        async function captureSession(): Promise<boolean> {
            if (resolved || !loginWindow) return false;

            try {
                // Get all cookies from grok.com and x.ai
                const allCookies = await loginSession.cookies.get({});
                const grokCookies = allCookies.filter(c =>
                    c.domain?.includes('grok.com') ||
                    c.domain?.includes('.x.ai') ||
                    c.domain?.includes('x.com')
                );

                if (grokCookies.length === 0) return false;

                // Check if we have actual auth cookies (not just tracking cookies)
                const hasAuthCookie = grokCookies.some(c =>
                    c.name.includes('sso') ||
                    c.name.includes('sess') ||
                    c.name.includes('auth') ||
                    c.name.includes('token') ||
                    c.name.includes('ct0') ||
                    c.name === '_ga_user'
                );

                if (!hasAuthCookie) return false;

                resolved = true;

                // Build the cookie string
                const cookieString = grokCookies
                    .map(c => `${c.name}=${c.value}`)
                    .join('; ');

                // Try to extract CSRF token and other headers from the page
                let csrfToken = '';
                let bearerToken = '';
                try {
                    // Execute JS in the login window to grab tokens from page context
                    const pageData = await loginWindow!.webContents.executeJavaScript(`
            (function() {
              // Try to find CSRF token in meta tags
              const csrfMeta = document.querySelector('meta[name="csrf-token"]');
              const csrf = csrfMeta ? csrfMeta.content : '';
              
              // Try to find auth/bearer tokens in localStorage
              let bearer = '';
              try {
                for (let i = 0; i < localStorage.length; i++) {
                  const key = localStorage.key(i);
                  const val = localStorage.getItem(key);
                  if (key && (key.includes('token') || key.includes('auth') || key.includes('bearer'))) {
                    if (val && val.length > 20 && val.length < 2000) {
                      bearer = val;
                    }
                  }
                }
              } catch(e) {}
              
              // Try sessionStorage too
              try {
                for (let i = 0; i < sessionStorage.length; i++) {
                  const key = sessionStorage.key(i);
                  const val = sessionStorage.getItem(key);
                  if (key && (key.includes('token') || key.includes('auth'))) {
                    if (val && val.length > 20 && val.length < 2000) {
                      bearer = val;
                    }
                  }
                }
              } catch(e) {}
              
              return { csrf, bearer, url: window.location.href };
            })();
          `);
                    csrfToken = pageData.csrf || '';
                    bearerToken = pageData.bearer || '';
                    console.log(`[GrokLogin] Page data: csrf=${csrfToken ? 'found' : 'none'}, bearer=${bearerToken ? 'found' : 'none'}, url=${pageData.url}`);
                } catch (err) {
                    console.log('[GrokLogin] Could not extract page tokens:', err);
                }

                // Also capture the ct0 cookie specifically (Twitter/X CSRF token pattern)
                const ct0Cookie = grokCookies.find(c => c.name === 'ct0');
                if (ct0Cookie && !csrfToken) {
                    csrfToken = ct0Cookie.value;
                }

                console.log(`[GrokLogin] Captured ${grokCookies.length} cookies`);
                console.log(`[GrokLogin] Cookie names: ${grokCookies.map(c => c.name).join(', ')}`);

                // Send everything to backend
                sendToBackend({
                    type: 'auth:grok-session',
                    data: {
                        cookies: cookieString,
                        csrfToken,
                        bearerToken,
                        cookieCount: grokCookies.length,
                        cookieNames: grokCookies.map(c => c.name),
                    },
                });

                resolve({
                    success: true,
                    cookieCount: grokCookies.length,
                    hasCsrf: !!csrfToken,
                    hasBearer: !!bearerToken,
                });

                setTimeout(() => {
                    if (loginWindow) { loginWindow.close(); loginWindow = null; }
                }, 500);

                return true;
            } catch (err: any) {
                console.error('[GrokLogin] Error capturing session:', err);
                return false;
            }
        }

        // Monitor navigation for successful login
        loginWindow.webContents.on('did-navigate', async (_event, url) => {
            console.log('[GrokLogin] Navigated to:', url);

            // If redirected to grok.com after login
            if ((url.includes('grok.com') && !url.includes('sign-in')) ||
                (url.includes('x.ai') && !url.includes('sign-in'))) {
                // Wait for page to fully load before capturing
                setTimeout(() => captureSession(), 2000);
            }
        });

        loginWindow.webContents.on('did-finish-load', async () => {
            const url = loginWindow?.webContents.getURL() || '';
            console.log('[GrokLogin] Page loaded:', url);

            if ((url.includes('grok.com') && !url.includes('sign-in')) ||
                (url.includes('x.ai') && url.includes('account'))) {
                setTimeout(() => captureSession(), 1500);
            }
        });

        // Periodic cookie check as fallback
        const cookieCheck = setInterval(async () => {
            if (resolved || !loginWindow) {
                clearInterval(cookieCheck);
                return;
            }

            const url = loginWindow?.webContents.getURL() || '';
            if (url.includes('grok.com') && !url.includes('sign-in')) {
                await captureSession();
            }
        }, 4000);

        loginWindow.on('closed', () => {
            clearInterval(cookieCheck);
            loginWindow = null;
            if (!resolved) {
                reject(new Error('Login window closed without completing sign-in'));
            }
        });
    });
}

// ─── IPC Handlers ─────────────────────────────────────
function registerIpcHandlers() {
    const ipcChannels = [
        'auth.startLogin', 'auth.disconnect', 'auth.connectApiKey', 'auth.getLoginUrl',
        'accounts.list',
        'projects.create', 'projects.list', 'projects.get',
        'dataset.pasteText', 'dataset.importCSV', 'dataset.importImages',
        'dataset.list',
        'presets.list', 'presets.create', 'presets.update',
        'batch.start', 'batch.pause', 'batch.resume', 'batch.cancel',
        'batch.get', 'jobs.list',
        'exports.exportCSV', 'exports.bulkDownload',
        'settings.get', 'settings.update',
    ];

    for (const channel of ipcChannels) {
        ipcMain.handle(channel, async (_event, ...args: any[]) => {
            // Grok web login
            if (channel === 'auth.startLogin') {
                const providerName = args[0] || 'grok';

                if (providerName === 'grok') {
                    try {
                        const result = await openGrokLoginWindow();
                        return result;
                    } catch (err: any) {
                        return { error: err.message };
                    }
                }

                // Fallback: OAuth for mock provider
                const result = await sendToBackendAsync({ type: 'ipc', channel, args });
                if (result?.authUrl) {
                    shell.openExternal(result.authUrl);
                }
                return result;
            }

            if (channel === 'dataset.importCSV' || channel === 'dataset.importImages') {
                const filters = channel === 'dataset.importCSV'
                    ? [{ name: 'CSV Files', extensions: ['csv', 'txt'] }]
                    : [{ name: 'Images', extensions: ['png', 'jpg', 'jpeg', 'webp'] }];
                const result = await dialog.showOpenDialog(mainWindow!, {
                    properties: channel === 'dataset.importImages' ? ['openFile', 'multiSelections'] : ['openFile'],
                    filters,
                });
                if (result.canceled) return [];
                return sendToBackendAsync({ type: 'ipc', channel, args: [...args, result.filePaths] });
            }

            return sendToBackendAsync({ type: 'ipc', channel, args });
        });
    }

    // Folder picker
    ipcMain.handle('dialog.selectFolder', async () => {
        if (!mainWindow) return null;
        const result = await dialog.showOpenDialog(mainWindow, {
            properties: ['openDirectory', 'createDirectory'],
            title: 'Select Output Folder',
        });
        return result.canceled ? null : result.filePaths[0];
    });
}

// ─── Backend Communication ────────────────────────────
let pendingRequests = new Map<string, { resolve: Function; reject: Function }>();
let requestId = 0;

function sendToBackendAsync(msg: any): Promise<any> {
    return new Promise((resolve, reject) => {
        const id = String(++requestId);
        pendingRequests.set(id, { resolve, reject });
        sendToBackend({ ...msg, requestId: id });
        setTimeout(() => {
            if (pendingRequests.has(id)) {
                pendingRequests.delete(id);
                reject(new Error('Backend request timeout'));
            }
        }, 60000);
    });
}

// ─── App Lifecycle ────────────────────────────────────
app.whenReady().then(async () => {
    registerProtocol();
    registerIpcHandlers();

    const dbPath = path.join(app.getPath('userData'), 'grok-studio.db');
    spawnBackend(dbPath, isDev);

    onBackendMessage((msg: any) => {
        if (msg.requestId && pendingRequests.has(msg.requestId)) {
            const { resolve, reject } = pendingRequests.get(msg.requestId)!;
            pendingRequests.delete(msg.requestId);
            if (msg.error) reject(new Error(msg.error));
            else resolve(msg.result);
            return;
        }

        if (mainWindow && !mainWindow.isDestroyed()) {
            const eventTypes = ['auth:connected', 'auth:error', 'batch:progress', 'job:update', 'batch:status'];
            if (eventTypes.includes(msg.type)) {
                mainWindow.webContents.send(msg.type, msg.data);
            }
        }
    });

    setupDeepLinkHandler(handleDeepLink);
    createWindow();

    app.on('activate', () => {
        if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
});

app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
});

app.on('before-quit', () => {
    stopBackend();
});

app.on('open-url', (_event, url) => {
    handleDeepLink(url);
});
