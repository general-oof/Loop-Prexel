import { UiohookKey, uIOhook } from 'uiohook-napi';
import type { HotkeySettings } from './settingsTypes';

interface KeyListenerCallbacks {
    onCaptureStart: () => void;
    onCaptureStop: () => void;
    onToggleDashboard: () => void;
    onTextInput: () => void;
}

const FRIENDLY_KEY_NAMES: Record<number, string> = {
    [UiohookKey.CtrlLeft]: 'Ctrl',
    [UiohookKey.CtrlRight]: 'Ctrl',
    [UiohookKey.AltLeft]: 'Alt',
    [UiohookKey.AltRight]: 'Alt',
    [UiohookKey.ShiftLeft]: 'Shift',
    [UiohookKey.ShiftRight]: 'Shift',
    [UiohookKey.MetaLeft]: 'Win',
    [UiohookKey.MetaRight]: 'Win',
    [UiohookKey.Space]: 'Space',
    [UiohookKey.Enter]: 'Enter',
    [UiohookKey.Escape]: 'Esc',
};

const CANONICAL_KEYS = {
    Ctrl: UiohookKey.CtrlLeft,
    Alt: UiohookKey.AltLeft,
    Shift: UiohookKey.ShiftLeft,
    Meta: UiohookKey.MetaLeft,
};

const DEFAULT_HOTKEYS: HotkeySettings = {
    capture: {
        keys: [UiohookKey.CtrlLeft, UiohookKey.AltLeft],
        holdMs: 250,
    },
    dashboard: {
        keys: [UiohookKey.AltLeft, UiohookKey.Space],
    },
};

let currentHotkeys: HotkeySettings = { ...DEFAULT_HOTKEYS };

let callbacksRef: KeyListenerCallbacks | null = null;
let isInitialized = false;

const pressedKeys = new Set<number>();
let isDashboardTriggered = false;
let isCapturing = false;
let captureTimer: NodeJS.Timeout | null = null;

let recordingTarget: keyof HotkeySettings | null = null;
let recordingBuffer = new Set<number>();
let onHotkeyRecorded: ((target: keyof HotkeySettings, keys: number[]) => void) | null = null;

function dedupeKeys(keys: number[]): number[] {
    return Array.from(new Set(keys)).sort((a, b) => a - b);
}

function normalizeKeyCode(keyCode: number): number {
    if (keyCode === UiohookKey.CtrlLeft || keyCode === UiohookKey.CtrlRight) return CANONICAL_KEYS.Ctrl;
    if (keyCode === UiohookKey.AltLeft || keyCode === UiohookKey.AltRight) return CANONICAL_KEYS.Alt;
    if (keyCode === UiohookKey.ShiftLeft || keyCode === UiohookKey.ShiftRight) return CANONICAL_KEYS.Shift;
    if (keyCode === UiohookKey.MetaLeft || keyCode === UiohookKey.MetaRight) return CANONICAL_KEYS.Meta;
    return keyCode;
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
    const normalizeBinding = (keys: number[]) => dedupeKeys(keys.map((k) => normalizeKeyCode(k)));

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
                callbacksRef?.onTextInput();
            }
            else if (isCapturing) {
                isCapturing = false;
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
    callbacksRef = null;
    isInitialized = false;
    uIOhook.stop();
}
