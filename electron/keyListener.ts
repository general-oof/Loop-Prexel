import { UiohookKey, uIOhook } from 'uiohook-napi';
import type { HotkeySettings } from './settingsTypes';

interface KeyListenerCallbacks {
    onCaptureStart: () => void;
    onCaptureStop: () => void;
    onToggleDashboard: () => void;
    onTextInput: () => void;
}

const FRIENDLY_KEY_NAMES: Record<number, string> = {
    [UiohookKey.Ctrl]: 'Left Ctrl',
    [UiohookKey.CtrlRight]: 'Right Ctrl',
    [UiohookKey.Alt]: 'Left Alt',
    [UiohookKey.AltRight]: 'Right Alt',
    [UiohookKey.Shift]: 'Left Shift',
    [UiohookKey.ShiftRight]: 'Right Shift',
    [UiohookKey.Meta]: 'Left Cmd',
    [UiohookKey.MetaRight]: 'Right Cmd',
    [UiohookKey.Space]: 'Space',
    [UiohookKey.Enter]: 'Enter',
    [UiohookKey.Escape]: 'Esc',
};

function getPlatformDefaultHotkeys(): HotkeySettings {
    if (process.platform === 'darwin') {
        return {
            capture: {
                keys: [UiohookKey.MetaRight, UiohookKey.AltRight],
                holdMs: 250,
            },
            dashboard: {
                keys: [UiohookKey.Space, UiohookKey.AltRight],
            },
        };
    }

    if (process.platform === 'win32') {
        return {
            capture: {
                keys: [UiohookKey.CtrlRight, UiohookKey.AltRight],
                holdMs: 250,
            },
            dashboard: {
                keys: [UiohookKey.Space, UiohookKey.AltRight],
            },
        };
    }

    return {
        capture: {
            keys: [UiohookKey.Ctrl, UiohookKey.Alt],
            holdMs: 250,
        },
        dashboard: {
            keys: [UiohookKey.Alt, UiohookKey.Space],
        },
    };
}

const DEFAULT_HOTKEYS: HotkeySettings = getPlatformDefaultHotkeys();

let currentHotkeys: HotkeySettings = { ...DEFAULT_HOTKEYS };

let callbacksRef: KeyListenerCallbacks | null = null;
let isInitialized = false;

const pressedKeys = new Set<number>();
let isDashboardTriggered = false;
let isCapturing = false;
let captureTimer: NodeJS.Timeout | null = null;
let suppressTriggersUntil = 0;

let recordingTarget: keyof HotkeySettings | null = null;
let recordingBuffer = new Set<number>();
let onHotkeyRecorded: ((target: keyof HotkeySettings, keys: number[]) => void) | null = null;

function dedupeKeys(keys: number[]): number[] {
    return Array.from(new Set(keys)).sort((a, b) => a - b);
}

function normalizeKeyCode(keyCode: number): number {
    return keyCode;
}

function suppressTriggers(ms = 500) {
    suppressTriggersUntil = Date.now() + ms;
}

function isBindingPressed(keys: number[]): boolean {
    if (keys.length === 0) return false;
    return keys.every((key) => pressedKeys.has(key));
}

function stopCaptureIfRunning() {
    if (captureTimer) {
        clearTimeout(captureTimer);
        captureTimer = null;
    }
    if (isCapturing) {
        isCapturing = false;
        callbacksRef?.onCaptureStop();
    }
}

function getFriendlyKeyName(keyCode: number): string {
    if (FRIENDLY_KEY_NAMES[keyCode]) {
        return FRIENDLY_KEY_NAMES[keyCode];
    }
    const enumName = (UiohookKey as unknown as Record<number, string>)[keyCode];
    if (!enumName) return `Key ${keyCode}`;
    return enumName
        .replace(/(Left|Right)$/g, '')
        .replace('Backslash', '\\')
        .replace(/([a-z])([A-Z])/g, '$1 $2');
}

export function formatHotkey(keys: number[]): string {
    return dedupeKeys(keys)
        .map((key) => getFriendlyKeyName(key))
        .join(' + ');
}

export function getDefaultHotkeys(): HotkeySettings {
    return {
        capture: {
            keys: [...DEFAULT_HOTKEYS.capture.keys],
            holdMs: DEFAULT_HOTKEYS.capture.holdMs,
        },
        dashboard: {
            keys: [...DEFAULT_HOTKEYS.dashboard.keys],
        },
    };
}

export function updateHotkeyBindings(hotkeys: HotkeySettings) {
    const normalizeBinding = (keys: number[]) => dedupeKeys(keys.map((k) => Number(k)).filter((k) => Number.isFinite(k)));

    currentHotkeys = {
        capture: {
            keys: normalizeBinding(hotkeys.capture.keys),
            holdMs: Math.max(100, hotkeys.capture.holdMs ?? 250),
        },
        dashboard: {
            keys: normalizeBinding(hotkeys.dashboard.keys),
        },
    };
    console.log(`[Loop] Hotkeys updated: capture=${formatHotkey(currentHotkeys.capture.keys)}, dashboard=${formatHotkey(currentHotkeys.dashboard.keys)}`);
}

export function startHotkeyRecording(
    target: keyof HotkeySettings,
    callback: (target: keyof HotkeySettings, keys: number[]) => void,
) {
    recordingTarget = target;
    recordingBuffer = new Set<number>();
    onHotkeyRecorded = callback;
    stopCaptureIfRunning();
}

export function cancelHotkeyRecording() {
    recordingTarget = null;
    recordingBuffer = new Set<number>();
    onHotkeyRecorded = null;
}

export function setupKeyListener(callbacks: KeyListenerCallbacks, hotkeys: HotkeySettings = DEFAULT_HOTKEYS) {
    callbacksRef = callbacks;
    updateHotkeyBindings(hotkeys);
    if (isInitialized) return;

    uIOhook.on('keydown', (e) => {
        const normalizedKey = normalizeKeyCode(e.keycode);
        pressedKeys.add(normalizedKey);

        if (Date.now() < suppressTriggersUntil) {
            return;
        }

        if (recordingTarget) {
            recordingBuffer.add(normalizedKey);
            return;
        }

        // Dashboard Toggle
        if (!isDashboardTriggered && isBindingPressed(currentHotkeys.dashboard.keys)) {
            stopCaptureIfRunning();
            isDashboardTriggered = true;
            callbacksRef?.onToggleDashboard();
            return;
        }

        // Start capture logic (tap => text, hold => voice)
        if (isBindingPressed(currentHotkeys.capture.keys) && !isCapturing && !captureTimer && !isDashboardTriggered) {
            captureTimer = setTimeout(() => {
                isCapturing = true;
                captureTimer = null;
                callbacksRef?.onCaptureStart();
            }, Math.max(100, currentHotkeys.capture.holdMs ?? 250));
        }
    });

    uIOhook.on('keyup', (e) => {
        const normalizedKey = normalizeKeyCode(e.keycode);
        pressedKeys.delete(normalizedKey);

        if (recordingTarget) {
            if (pressedKeys.size === 0 && recordingBuffer.size > 0) {
                const keys = dedupeKeys(Array.from(recordingBuffer));
                onHotkeyRecorded?.(recordingTarget, keys);
                recordingTarget = null;
                recordingBuffer = new Set<number>();
                onHotkeyRecorded = null;
            }
            return;
        }

        if (isDashboardTriggered && !isBindingPressed(currentHotkeys.dashboard.keys)) {
            isDashboardTriggered = false;
        }

        // Capture combo released
        if (!isBindingPressed(currentHotkeys.capture.keys)) {
            if (captureTimer) {
                clearTimeout(captureTimer);
                captureTimer = null;
                suppressTriggers(700);
                callbacksRef?.onTextInput();
            }
            else if (isCapturing) {
                isCapturing = false;
                suppressTriggers(300);
                callbacksRef?.onCaptureStop();
            }
        }
    });

    uIOhook.start();
    isInitialized = true;
    console.log('[Loop] Key listener started');
}

export function stopKeyListener() {
    cancelHotkeyRecording();
    pressedKeys.clear();
    isDashboardTriggered = false;
    suppressTriggersUntil = 0;
    callbacksRef = null;
    isInitialized = false;
    uIOhook.stop();
}
