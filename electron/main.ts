import { app, BrowserWindow, ipcMain, dialog, safeStorage } from 'electron';
import { fork, ChildProcess } from 'child_process';
import path from 'path';

let mainWindow: BrowserWindow | null = null;
let backendProcess: ChildProcess | null = null;

const isDev = !app.isPackaged;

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
        },
    });

    if (isDev) {
        mainWindow.loadURL('http://localhost:5173');
        mainWindow.webContents.openDevTools();
    } else {
        mainWindow.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
    }

    mainWindow.on('closed', () => {
        mainWindow = null;
    });
}

function startBackend() {
    const backendPath = isDev
        ? path.join(__dirname, '..', 'dist-backend', 'server.js')
        : path.join(process.resourcesPath, 'dist-backend', 'server.js');

    backendProcess = fork(backendPath, [], {
        env: {
            ...process.env,
            DATABASE_URL: `file:${path.join(app.getPath('userData'), 'grok-studio.db')}`,
            NODE_ENV: isDev ? 'development' : 'production',
        },
        stdio: ['pipe', 'pipe', 'pipe', 'ipc'],
    });

    backendProcess.on('message', (msg: any) => {
        if (mainWindow && !mainWindow.isDestroyed()) {
            if (msg.type === 'job:progress') {
                mainWindow.webContents.send('job:progress', msg.data);
            } else if (msg.type === 'batch:update') {
                mainWindow.webContents.send('batch:update', msg.data);
            } else if (msg.type === 'app:error') {
                mainWindow.webContents.send('app:error', msg.data);
            }
        }
    });

    backendProcess.stdout?.on('data', (data: Buffer) => {
        console.log(`[Backend] ${data.toString()}`);
    });

    backendProcess.stderr?.on('data', (data: Buffer) => {
        console.error(`[Backend Error] ${data.toString()}`);
    });

    backendProcess.on('exit', (code) => {
        console.log(`Backend process exited with code ${code}`);
        if (code !== 0 && mainWindow && !mainWindow.isDestroyed()) {
            mainWindow.webContents.send('app:error', {
                message: `Backend process crashed with code ${code}`,
                code: 'BACKEND_CRASH',
            });
        }
    });
}

function registerIpcHandlers() {
    // Token encryption/decryption
    ipcMain.handle('token:encrypt', (_event, plaintext: string) => {
        if (!safeStorage.isEncryptionAvailable()) {
            return Buffer.from(plaintext).toString('base64');
        }
        return safeStorage.encryptString(plaintext).toString('base64');
    });

    ipcMain.handle('token:decrypt', (_event, encrypted: string) => {
        if (!safeStorage.isEncryptionAvailable()) {
            return Buffer.from(encrypted, 'base64').toString('utf-8');
        }
        return safeStorage.decryptString(Buffer.from(encrypted, 'base64'));
    });

    // Folder picker
    ipcMain.handle('dialog:selectFolder', async () => {
        if (!mainWindow) return null;
        const result = await dialog.showOpenDialog(mainWindow, {
            properties: ['openDirectory', 'createDirectory'],
            title: 'Select Output Folder',
        });
        return result.canceled ? null : result.filePaths[0];
    });

    // Batch controls → forward to backend
    ipcMain.on('batch:pause', (_event, data) => {
        backendProcess?.send({ type: 'batch:pause', data });
    });

    ipcMain.on('batch:resume', (_event, data) => {
        backendProcess?.send({ type: 'batch:resume', data });
    });

    ipcMain.on('batch:cancel', (_event, data) => {
        backendProcess?.send({ type: 'batch:cancel', data });
    });
}

app.whenReady().then(() => {
    registerIpcHandlers();
    startBackend();
    createWindow();

    app.on('activate', () => {
        if (BrowserWindow.getAllWindows().length === 0) {
            createWindow();
        }
    });
});

app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
        app.quit();
    }
});

app.on('before-quit', () => {
    if (backendProcess) {
        backendProcess.kill();
        backendProcess = null;
    }
});
