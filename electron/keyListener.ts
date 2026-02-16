import { UiohookKey, uIOhook } from 'uiohook-napi';

interface KeyListenerCallbacks {
    onCaptureStart: () => void;
    onCaptureStop: () => void;
    onToggleDashboard: () => void;
    onTextInput: () => void;
}

let isRCtrlPressed = false;
let isRAltPressed = false;
let isSpacePressed = false;
let isCapturing = false;
let captureTimer: NodeJS.Timeout | null = null;

export function setupKeyListener(callbacks: KeyListenerCallbacks) {
    uIOhook.on('keydown', (e) => {
        if (e.keycode === UiohookKey.CtrlRight) isRCtrlPressed = true;
        if (e.keycode === UiohookKey.AltRight) isRAltPressed = true;
        if (e.keycode === UiohookKey.Space) isSpacePressed = true;

        // Dashboard Toggle: RAlt + Space
        if (isRAltPressed && isSpacePressed) {
            // Cancel any pending capture timer
            if (captureTimer) {
                clearTimeout(captureTimer);
                captureTimer = null;
            }
            // If we were capturing, stop it
            if (isCapturing) {
                isCapturing = false;
                callbacks.onCaptureStop();
            }
            callbacks.onToggleDashboard();
            return;
        }

        // Start capture logic: RCtrl + RAlt (Space must NOT be pressed)
        if (isRCtrlPressed && isRAltPressed && !isSpacePressed && !isCapturing && !captureTimer) {
            // Start a timer instead of immediate capture
            captureTimer = setTimeout(() => {
                isCapturing = true;
                captureTimer = null;
                callbacks.onCaptureStart();
            }, 250); // 250ms hold required for voice
        }
    });

    uIOhook.on('keyup', (e) => {
        if (e.keycode === UiohookKey.CtrlRight) isRCtrlPressed = false;
        if (e.keycode === UiohookKey.AltRight) isRAltPressed = false;
        if (e.keycode === UiohookKey.Space) isSpacePressed = false;

        // If either modifier is released
        if (!isRCtrlPressed || !isRAltPressed) {
            // Valid "Tap": Timer was running but not yet capturing
            if (captureTimer) {
                clearTimeout(captureTimer);
                captureTimer = null;
                callbacks.onTextInput(); // Trigger Text Input
            }
            // Valid "Hold": Was capturing, now stop
            else if (isCapturing) {
                isCapturing = false;
                callbacks.onCaptureStop();
            }
        }
    });

    uIOhook.start();
    console.log('[Loop] Key listener started: RCtrl+RAlt=Capture, +Space=Dashboard');
}

export function stopKeyListener() {
    uIOhook.stop();
}
