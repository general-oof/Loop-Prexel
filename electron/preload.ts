import { contextBridge, ipcRenderer } from 'electron';

// Expose a safe API to the renderer process
contextBridge.exposeInMainWorld('loopAPI', {
    // Capture
    captureContext: () => ipcRenderer.invoke('capture:context'),
    captureScreenshot: () => ipcRenderer.invoke('capture:screenshot'),
    transcribeAudio: (audioBuffer: ArrayBuffer) =>
        ipcRenderer.invoke('capture:transcribe', audioBuffer),

    // Ingestion
    ingestCapture: (data: any) => ipcRenderer.invoke('capture:ingest', data),

    // Overlay control
    hideOverlay: () => ipcRenderer.send('overlay:hide'),

    // Onboarding
    completeOnboarding: () => ipcRenderer.send('onboarding:complete'),

    // Settings
    getSettings: () => ipcRenderer.invoke('app:get-settings'),
    getActiveCount: () => ipcRenderer.invoke('app:active-count'),

    // Resurface actions
    resurfaceAction: (action: string, loopId: string, extra?: string) =>
        ipcRenderer.send('resurface:action', action, loopId, extra),
    hideResurface: () => ipcRenderer.send('resurface:hide'),

    // Dashboard
    getLoops: () => ipcRenderer.invoke('dashboard:get-loops'),
    getUserSettings: () => ipcRenderer.invoke('settings:get'),
    updateUserSettings: (settings: any) => ipcRenderer.invoke('settings:update', settings),
    startHotkeyRecording: (target: 'capture' | 'dashboard') => ipcRenderer.send('hotkey:record:start', target),
    cancelHotkeyRecording: () => ipcRenderer.send('hotkey:record:cancel'),
    dashboardDelete: (loopId: string) => ipcRenderer.send('dashboard:delete', loopId),
    dashboardArchive: (loopId: string) => ipcRenderer.send('dashboard:archive', loopId),
    hideDashboard: () => ipcRenderer.send('dashboard:hide'),
    onDashboardRefresh: (callback: () => void) => {
        ipcRenderer.on('dashboard:refresh', callback);
        return () => ipcRenderer.removeListener('dashboard:refresh', callback);
    },
    onHotkeyRecorded: (callback: (data: any) => void) => {
        const handler = (_event: any, data: any) => callback(data);
        ipcRenderer.on('hotkey:recorded', handler);
        return () => ipcRenderer.removeListener('hotkey:recorded', handler);
    },

    // Event listeners
    onCaptureStart: (callback: () => void) => {
        ipcRenderer.on('capture:start', callback);
        return () => ipcRenderer.removeListener('capture:start', callback);
    },
    onCaptureStop: (callback: () => void) => {
        ipcRenderer.on('capture:stop', callback);
        return () => ipcRenderer.removeListener('capture:stop', callback);
    },
    onTextInput: (callback: (context: any) => void) => {
        const handler = (_event: any, context: any) => callback(context);
        ipcRenderer.on('capture:text', handler);
        return () => ipcRenderer.removeListener('capture:text', handler);
    },
    onResurfaceShow: (callback: (data: any) => void) => {
        const handler = (_event: any, data: any) => callback(data);
        ipcRenderer.on('resurface:show', handler);
        return () => ipcRenderer.removeListener('resurface:show', handler);
    },
});
