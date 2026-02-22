import { app, BrowserWindow, ipcMain, screen, globalShortcut } from 'electron';
import path from 'path';
import { setupTray, updateTrayMenu } from './tray';
import {
    setupKeyListener,
    updateHotkeyBindings,
    startHotkeyRecording,
    cancelHotkeyRecording,
    getDefaultHotkeys,
    formatHotkey,
} from './keyListener';
import { captureContext, captureScreenshot } from './capture';
import { transcribeAudio } from './deepgram';
import {
    getDatabase,
    updateLoopStatus,
    addClarification,
    getActiveLoopCount,
    getAllLoops,
    setDismissedUntil,
    getAppSetting,
    setAppSetting,
} from './database';
import { warmupEmbeddings } from './embeddings';
import { reindexAllVectors } from './reindex';
import { ingestCapture } from './ingest';
import {
    startHeartbeat,
    setOverlayWindowRef,
    stopHeartbeat,
    setHeartbeatSettingsProvider,
    setHeartbeatReminderShownHandler,
} from './heartbeat';
import dotenv from 'dotenv';
import type { UserSettings, HotkeySettings } from './settingsTypes';

dotenv.config();

let overlayWindow: BrowserWindow | null = null;
let onboardingWindow: BrowserWindow | null = null;
let resurfaceWindow: BrowserWindow | null = null;
let dashboardWindow: BrowserWindow | null = null;

const SETTINGS_KEY = 'user_settings';

const DEFAULT_USER_SETTINGS: UserSettings = {
    reminder: {
        mode: 'daily',
        basis: 'clock',
        time: '10:00',
        lastTriggeredAt: null,
    },
    hotkeys: getDefaultHotkeys(),
    cooldowns: {
        afterCaptureMs: 5 * 60 * 1000,
        afterDismissMs: 30 * 60 * 1000,
        afterShownMs: 5 * 60 * 1000,
    },
    captureContext: {
        mode: 'current',
        customPlatform: '',
    },
};

let userSettings: UserSettings = { ...DEFAULT_USER_SETTINGS };

const VITE_DEV_SERVER_URL = process.env.VITE_DEV_SERVER_URL;

function deepCloneSettings(settings: UserSettings): UserSettings {
    return {
        reminder: { ...settings.reminder },
        hotkeys: {
            capture: {
                keys: [...settings.hotkeys.capture.keys],
                holdMs: settings.hotkeys.capture.holdMs,
            },
            dashboard: {
                keys: [...settings.hotkeys.dashboard.keys],
            },
        },
        cooldowns: { ...settings.cooldowns },
        captureContext: { ...settings.captureContext },
    };
}

function sanitizeTime(time: string): string {
    const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(time);
    if (!match) return '10:00';
    return `${match[1]}:${match[2]}`;
}

function sanitizeHotkeys(hotkeys: HotkeySettings): HotkeySettings {
    const normalizeKey = (code: number) => {
        // ctrl: left=29, right=3612 -> 29
        if (code === 29 || code === 3612) return 29;
        // alt: left=56, right=3613 -> 56
        if (code === 56 || code === 3613) return 56;
        // shift: left=42, right=54 -> 42
        if (code === 42 || code === 54) return 42;
        // meta: left=3675, right=3676 -> 3675
        if (code === 3675 || code === 3676) return 3675;
        return code;
    };

    const captureKeys = Array.from(new Set((hotkeys.capture.keys || []).map(normalizeKey)))
        .filter((k) => Number.isFinite(k))
        .map((k) => Number(k))
        .sort((a, b) => a - b);
    const dashboardKeys = Array.from(new Set((hotkeys.dashboard.keys || []).map(normalizeKey)))
        .filter((k) => Number.isFinite(k))
        .map((k) => Number(k))
        .sort((a, b) => a - b);

    const fallback = getDefaultHotkeys();

    const safeCapture = captureKeys.length > 0 ? captureKeys : fallback.capture.keys;
    const safeDashboard = dashboardKeys.length > 0 ? dashboardKeys : fallback.dashboard.keys;

    // Avoid duplicate bindings by reverting dashboard hotkey to default
    const sameBinding = safeCapture.length === safeDashboard.length
        && safeCapture.every((k, idx) => k === safeDashboard[idx]);

    return {
        capture: {
            keys: safeCapture,
            holdMs: Math.max(100, Math.min(1000, hotkeys.capture.holdMs ?? 250)),
        },
        dashboard: {
            keys: sameBinding ? fallback.dashboard.keys : safeDashboard,
        },
    };
}

function sanitizeSettings(input: UserSettings): UserSettings {
    const reminderMode = ['never', 'daily', 'every2days'].includes(input.reminder.mode)
        ? input.reminder.mode
        : 'daily';
    const reminderBasis = input.reminder.basis === 'uptime' ? 'uptime' : 'clock';

    const captureMode = ['current', 'custom', 'none'].includes(input.captureContext?.mode)
        ? input.captureContext.mode
        : 'current';

    return {
        reminder: {
            mode: reminderMode,
            basis: reminderBasis,
            time: sanitizeTime(input.reminder.time),
            lastTriggeredAt: input.reminder.lastTriggeredAt || null,
        },
        hotkeys: sanitizeHotkeys(input.hotkeys),
        cooldowns: {
            afterCaptureMs: Math.max(60 * 1000, Math.min(14 * 24 * 60 * 60 * 1000, input.cooldowns.afterCaptureMs || DEFAULT_USER_SETTINGS.cooldowns.afterCaptureMs)),
            afterDismissMs: Math.max(60 * 1000, Math.min(14 * 24 * 60 * 60 * 1000, input.cooldowns.afterDismissMs || DEFAULT_USER_SETTINGS.cooldowns.afterDismissMs)),
            afterShownMs: Math.max(60 * 1000, Math.min(14 * 24 * 60 * 60 * 1000, input.cooldowns.afterShownMs || DEFAULT_USER_SETTINGS.cooldowns.afterShownMs)),
        },
        captureContext: {
            mode: captureMode,
            customPlatform: String(input.captureContext?.customPlatform || '').slice(0, 64),
        },
    };
}

function loadUserSettings(): UserSettings {
    const persisted = getAppSetting<UserSettings>(SETTINGS_KEY);
    if (!persisted) {
        return deepCloneSettings(DEFAULT_USER_SETTINGS);
    }
    const merged: UserSettings = {
        reminder: {
            ...DEFAULT_USER_SETTINGS.reminder,
            ...persisted.reminder,
        },
        hotkeys: {
            capture: {
                ...DEFAULT_USER_SETTINGS.hotkeys.capture,
                ...persisted.hotkeys?.capture,
                keys: persisted.hotkeys?.capture?.keys ?? DEFAULT_USER_SETTINGS.hotkeys.capture.keys,
            },
            dashboard: {
                ...DEFAULT_USER_SETTINGS.hotkeys.dashboard,
                ...persisted.hotkeys?.dashboard,
                keys: persisted.hotkeys?.dashboard?.keys ?? DEFAULT_USER_SETTINGS.hotkeys.dashboard.keys,
            },
        },
        cooldowns: {
            ...DEFAULT_USER_SETTINGS.cooldowns,
            ...persisted.cooldowns,
        },
        captureContext: {
            ...DEFAULT_USER_SETTINGS.captureContext,
            ...persisted.captureContext,
        },
    };
    return sanitizeSettings(merged);
}

function saveUserSettings(next: UserSettings) {
    userSettings = sanitizeSettings(next);
    setAppSetting(SETTINGS_KEY, userSettings);
    updateHotkeyBindings(userSettings.hotkeys);
}

function markReminderTriggeredNow() {
    const next = deepCloneSettings(userSettings);
    next.reminder.lastTriggeredAt = new Date().toISOString();
    saveUserSettings(next);
}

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
                setDismissedUntil(loopId, new Date(Date.now() + userSettings.cooldowns.afterDismissMs).toISOString());
                console.log(`[Loop] Item ${loopId} deferred to "Later"`);
                break;
            case 'deleted':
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

    ipcMain.handle('settings:get', () => {
        return userSettings;
    });

    ipcMain.handle('settings:update', (_event, nextSettings: UserSettings) => {
        saveUserSettings(nextSettings);
        return userSettings;
    });

    ipcMain.on('hotkey:record:start', (_event, target: keyof HotkeySettings) => {
        if (target !== 'capture' && target !== 'dashboard') return;

        startHotkeyRecording(target, (recordedTarget, keys) => {
            if (keys.length === 0) return;

            const draft = deepCloneSettings(userSettings);
            if (recordedTarget === 'capture') {
                draft.hotkeys.capture.keys = keys;
            } else {
                draft.hotkeys.dashboard.keys = keys;
            }
            saveUserSettings(draft);

            const payload = {
                target: recordedTarget,
                keys,
                label: formatHotkey(keys),
                settings: userSettings,
            };
            dashboardWindow?.webContents.send('hotkey:recorded', payload);
        });
    });

    ipcMain.on('hotkey:record:cancel', () => {
        cancelHotkeyRecording();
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
    userSettings = loadUserSettings();

    setupIPC();
    setupTray(showDashboard);
    createOverlayWindow();
    createResurfaceWindow();

    setHeartbeatSettingsProvider(() => userSettings);
    setHeartbeatReminderShownHandler(() => {
        markReminderTriggeredNow();
    });

    // Set up key listener for capture and dashboard toggle
    setupKeyListener({
        onCaptureStart: () => showOverlay('voice'),
        onCaptureStop: () => hideOverlay(),
        onToggleDashboard: () => showDashboard(),
        onTextInput: async () => {
            const context = await captureContext();
            showOverlay('text', context);
        },
    }, userSettings.hotkeys);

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
