import { app, BrowserWindow, ipcMain, screen, globalShortcut } from 'electron';
import path from 'path';
import { setupTray, updateTrayMenu } from './tray';
import { setupKeyListener } from './keyListener';
import { captureContext, captureScreenshot } from './capture';
import { transcribeAudio } from './deepgram';
import { getDatabase, updateLoopStatus, addClarification, getActiveLoopCount, getLoopById, getAllLoops } from './database';
import { warmupEmbeddings } from './embeddings';
import { reindexAllVectors } from './reindex';
import { ingestCapture } from './ingest';
import { startHeartbeat, setOverlayWindowRef, stopHeartbeat } from './heartbeat';
import dotenv from 'dotenv';

dotenv.config();

let overlayWindow: BrowserWindow | null = null;
let onboardingWindow: BrowserWindow | null = null;
let resurfaceWindow: BrowserWindow | null = null;
let dashboardWindow: BrowserWindow | null = null;

const VITE_DEV_SERVER_URL = process.env.VITE_DEV_SERVER_URL;

function createOverlayWindow() {
    const primaryDisplay = screen.getPrimaryDisplay();
    const { width, height } = primaryDisplay.workAreaSize;

    overlayWindow = new BrowserWindow({
        width: 380,
        height: 160,
        x: Math.round(width / 2 - 190),
        y: height - 180,
        frame: false,
        transparent: true,
        alwaysOnTop: true,
        skipTaskbar: true,
        resizable: false,
        focusable: false,
        show: false,
        webPreferences: {
            preload: path.join(__dirname, 'preload.js'),
            contextIsolation: true,
            nodeIntegration: false,
        },
    });

    overlayWindow.setIgnoreMouseEvents(true, { forward: true });

    if (VITE_DEV_SERVER_URL) {
        overlayWindow.loadURL(`${VITE_DEV_SERVER_URL}#overlay`);
    } else {
        overlayWindow.loadFile(path.join(__dirname, '../dist/index.html'), {
            hash: 'overlay',
        });
    }

    overlayWindow.on('closed', () => {
        overlayWindow = null;
    });
}

function createOnboardingWindow() {
    const primaryDisplay = screen.getPrimaryDisplay();
    const { width, height } = primaryDisplay.workAreaSize;

    onboardingWindow = new BrowserWindow({
        width: 520,
        height: 560,
        x: Math.round(width / 2 - 240),
        y: Math.round(height / 2 - 210),
        frame: false,
        transparent: true,
        resizable: false,
        show: true,
        webPreferences: {
            preload: path.join(__dirname, 'preload.js'),
            contextIsolation: true,
            nodeIntegration: false,
        },
    });

    if (VITE_DEV_SERVER_URL) {
        onboardingWindow.loadURL(`${VITE_DEV_SERVER_URL}#onboarding`);
    } else {
        onboardingWindow.loadFile(path.join(__dirname, '../dist/index.html'), {
            hash: 'onboarding',
        });
    }

    onboardingWindow.on('closed', () => {
        onboardingWindow = null;
    });
}

function createResurfaceWindow() {
    const primaryDisplay = screen.getPrimaryDisplay();
    const { width, height } = primaryDisplay.workAreaSize;

    resurfaceWindow = new BrowserWindow({
        width: 420,
        height: 340,
        x: width - 400,
        y: height - 340,
        frame: false,
        transparent: true,
        alwaysOnTop: true,
        skipTaskbar: true,
        resizable: false,
        focusable: true,
        show: false,
        webPreferences: {
            preload: path.join(__dirname, 'preload.js'),
            contextIsolation: true,
            nodeIntegration: false,
        },
    });

    if (VITE_DEV_SERVER_URL) {
        resurfaceWindow.loadURL(`${VITE_DEV_SERVER_URL}#resurface`);
    } else {
        resurfaceWindow.loadFile(path.join(__dirname, '../dist/index.html'), {
            hash: 'resurface',
        });
    }

    resurfaceWindow.on('closed', () => {
        resurfaceWindow = null;
    });
}

function createDashboardWindow() {
    const { width, height } = screen.getPrimaryDisplay().workAreaSize;

    dashboardWindow = new BrowserWindow({
        width: 480,
        height: 600,
        x: width - 500,
        y: height - 640,
        frame: false,
        transparent: false,
        alwaysOnTop: true,
        skipTaskbar: true,
        resizable: false,
        show: false,
        backgroundColor: '#FDFCF8',
        webPreferences: {
            preload: path.join(__dirname, 'preload.js'),
            contextIsolation: true,
            nodeIntegration: false,
        },
    });

    if (VITE_DEV_SERVER_URL) {
        dashboardWindow.loadURL(`${VITE_DEV_SERVER_URL}#dashboard`);
    } else {
        dashboardWindow.loadFile(path.join(__dirname, '../dist/index.html'), {
            hash: 'dashboard',
        });
    }

    dashboardWindow.on('blur', () => {
        dashboardWindow?.hide();
    });

    dashboardWindow.on('closed', () => {
        dashboardWindow = null;
    });
}

async function showOverlay(mode: 'voice' | 'text' = 'voice', contextData?: any) {
    if (!overlayWindow) createOverlayWindow();

    if (mode === 'text') {
        overlayWindow?.setIgnoreMouseEvents(false);
        overlayWindow?.setFocusable(true);
        overlayWindow?.show();
        overlayWindow?.focus();
        overlayWindow?.webContents.send('capture:text', contextData);
    } else {
        overlayWindow?.setIgnoreMouseEvents(true, { forward: true });
        overlayWindow?.setFocusable(false);
        overlayWindow?.show();
        overlayWindow?.webContents.send('capture:start');
    }
}

function hideOverlay() {
    overlayWindow?.webContents.send('capture:stop');
    // Reset window state when hiding
    setTimeout(() => {
        overlayWindow?.setIgnoreMouseEvents(true, { forward: true });
        overlayWindow?.setFocusable(false);
        // We don't hide immediately if animation is playing, but Overlay.tsx calls hideOverlay() 
        // which sends 'overlay:hide' IPC. This function sends 'capture:stop' to UI.
        // The actual hiding happens in ipcMain.on('overlay:hide').
    }, 100);
}

function showResurface(data: any) {
    if (!resurfaceWindow) createResurfaceWindow();

    // Wait for window to be ready, then send data
    if (resurfaceWindow?.webContents.isLoading()) {
        resurfaceWindow.webContents.once('did-finish-load', () => {
            resurfaceWindow?.webContents.send('resurface:show', data);
            resurfaceWindow?.show();
            resurfaceWindow?.focus();
        });
    } else {
        resurfaceWindow?.webContents.send('resurface:show', data);
        resurfaceWindow?.show();
        resurfaceWindow?.focus();
    }
}

function showDashboard() {
    if (!dashboardWindow) createDashboardWindow();

    if (dashboardWindow?.isVisible()) {
        dashboardWindow.hide();
    } else {
        dashboardWindow?.show();
        dashboardWindow?.focus();
    }
}


export { showDashboard };

// ─── IPC Handlers ───────────────────────────────────────────
function setupIPC() {
    ipcMain.handle('capture:context', async () => {
        return await captureContext();
    });

    ipcMain.handle('capture:screenshot', async () => {
        return await captureScreenshot();
    });

    ipcMain.handle('capture:transcribe', async (_event, audioBuffer: ArrayBuffer) => {
        return await transcribeAudio(Buffer.from(audioBuffer));
    });

    // Ingestion: store capture in SQLite + LanceDB
    ipcMain.handle('capture:ingest', async (_event, data) => {
        // Prevent storing "Electron" or "Loop" as context to avoid feedback loops
        if (data.appName === 'Electron' || data.appName === 'Loop' || data.appName === 'prexel-voice') {
            console.log('[Loop] Self-capture detected. Replacing context with "Global".');
            data.appName = 'Global';
            data.windowTitle = 'Quick Note';
        }

        const result = await ingestCapture(data);

        // Update tray count
        updateTrayMenu(getActiveLoopCount());

        // Notify dashboard to refresh if open
        dashboardWindow?.webContents.send('dashboard:refresh');

        return result;
    });

    ipcMain.on('overlay:hide', () => {
        overlayWindow?.hide();
    });

    ipcMain.on('onboarding:complete', () => {
        onboardingWindow?.close();
        onboardingWindow = null;
    });

    // Resolution actions for resurfaced items
    ipcMain.on('resurface:action', (_event, action: string, loopId: string, extra?: string) => {
        switch (action) {
            case 'use':
            case 'used':
                updateLoopStatus(loopId, 'archived');
                console.log(`[Loop] Item ${loopId} marked as "Used"`);
                break;
            case 'later':
                // Just hide — it will resurface later
                console.log(`[Loop] Item ${loopId} deferred to "Later"`);
                break;
            case 'not-relevant':
                updateLoopStatus(loopId, 'deleted');
                console.log(`[Loop] Item ${loopId} marked as "Not Relevant"`);
                break;
            case 'clarify':
                if (extra) {
                    addClarification(loopId, extra);
                    console.log(`[Loop] Clarification added to ${loopId}: "${extra}"`);
                }
                break;
        }

        // Hide the resurface window
        resurfaceWindow?.hide();

        // Update tray menu with new count
        updateTrayMenu(getActiveLoopCount());
    });

    ipcMain.on('resurface:hide', () => {
        resurfaceWindow?.hide();
    });

    ipcMain.handle('app:get-settings', () => {
        return {
            hasCompletedOnboarding: app.isPackaged
                ? true
                : !!process.env.SKIP_ONBOARDING,
        };
    });

    ipcMain.handle('app:active-count', () => {
        return getActiveLoopCount();
    });

    // Dashboard data
    ipcMain.handle('dashboard:get-loops', () => {
        return getAllLoops();
    });

    ipcMain.on('dashboard:delete', (_event, loopId: string) => {
        updateLoopStatus(loopId, 'deleted');
        console.log(`[Loop] Item ${loopId} deleted from dashboard`);
        updateTrayMenu(getActiveLoopCount());
        // Notify dashboard to refresh
        dashboardWindow?.webContents.send('dashboard:refresh');
    });

    ipcMain.on('dashboard:archive', (_event, loopId: string) => {
        updateLoopStatus(loopId, 'archived');
        console.log(`[Loop] Item ${loopId} archived from dashboard`);
        updateTrayMenu(getActiveLoopCount());
        dashboardWindow?.webContents.send('dashboard:refresh');
    });

    ipcMain.on('dashboard:hide', () => {
        dashboardWindow?.hide();
    });
}

// ─── App Lifecycle ──────────────────────────────────────────
app.whenReady().then(async () => {
    // Initialize storage
    await getDatabase();

    setupIPC();
    setupTray(showDashboard);
    createOverlayWindow();
    createResurfaceWindow();

    // Set up key listener for capture and dashboard toggle
    setupKeyListener({
        onCaptureStart: () => showOverlay('voice'),
        onCaptureStop: () => hideOverlay(),
        onToggleDashboard: () => showDashboard(),
        onTextInput: async () => {
            const context = await captureContext();
            showOverlay('text', context);
        },
    });

    // Show onboarding on first run
    createOnboardingWindow();

    // Initialize AI and vector store in background
    console.log('[Loop] Initializing AI engine...');
    try {
        await warmupEmbeddings();

        // Re-index all captures with fresh dual vectors
        await reindexAllVectors();

        // Start the context heartbeat (watches window changes)
        setOverlayWindowRef(resurfaceWindow);
        startHeartbeat();

        // Update tray with current count
        updateTrayMenu(getActiveLoopCount());

        console.log('[Loop] AI engine ready — semantic resurfacing active');
    } catch (error) {
        console.error('[Loop] AI engine initialization failed:', error);
        console.log('[Loop] App will work without semantic features');
    }
});

app.on('window-all-closed', () => {
    // Prevent app from quitting — it lives in the tray
});

app.on('before-quit', () => {
    stopHeartbeat();
});

// Hide dock icon on macOS
if (process.platform === 'darwin') {
    app.dock?.hide();
}

// Listen for resurface events from heartbeat
ipcMain.on('resurface:trigger', (_event, data) => {
    showResurface(data);
});

export { overlayWindow, onboardingWindow, resurfaceWindow };
