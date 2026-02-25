import { fork, ChildProcess } from 'child_process';
import path from 'path';

let backendProcess: ChildProcess | null = null;
let messageHandler: ((msg: any) => void) | null = null;

export function spawnBackend(dbPath: string, isDev: boolean) {
    // __dirname = <root>/dist-electron/ after compilation
    // dist-backend/ is a sibling directory at the project root
    const backendScript = isDev
        ? path.join(__dirname, '..', 'dist-backend', 'server.js')
        : path.join(process.resourcesPath!, 'dist-backend', 'server.js');

    console.log(`[ChildProcess] Spawning backend: ${backendScript}`);
    console.log(`[ChildProcess] DB path: ${dbPath}`);

    backendProcess = fork(backendScript, [], {
        env: {
            ...process.env,
            DATABASE_URL: `file:${dbPath}`,
            NODE_ENV: isDev ? 'development' : 'production',
        },
        stdio: ['pipe', 'pipe', 'pipe', 'ipc'],
    });

    backendProcess.stdout?.on('data', (data: Buffer) => {
        console.log(`[Backend] ${data.toString().trim()}`);
    });

    backendProcess.stderr?.on('data', (data: Buffer) => {
        console.error(`[Backend Error] ${data.toString().trim()}`);
    });

    backendProcess.on('message', (msg: any) => {
        if (messageHandler) messageHandler(msg);
    });

    backendProcess.on('error', (err) => {
        console.error(`[Backend] Spawn error:`, err.message);
    });

    backendProcess.on('exit', (code) => {
        console.log(`[Backend] Exited with code ${code}`);
    });
}

export function sendToBackend(msg: any) {
    if (backendProcess && backendProcess.connected) {
        backendProcess.send(msg);
    }
}

export function onBackendMessage(handler: (msg: any) => void) {
    messageHandler = handler;
}

export function stopBackend() {
    if (backendProcess) {
        backendProcess.kill();
        backendProcess = null;
    }
}
