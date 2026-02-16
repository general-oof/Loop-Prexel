// Type declarations for the loopAPI exposed by preload.ts

export interface ResurfaceData {
    loopId: string;
    transcript: string;
    appName: string;
    windowTitle: string;
    createdAt: string;
    similarity: number;
    screenshotPath: string | null;
    clarification: string | null;
}

export interface LoopItem {
    id: string;
    created_at: string;
    status: 'active' | 'archived' | 'deleted';
    transcript: string;
    app_name: string;
    window_title: string;
    url: string | null;
    domain: string | null;
    screenshot_path: string | null;
    clarification: string | null;
    last_shown_at: string | null;
    show_count: number;
}

export interface LoopAPI {
    captureContext: () => Promise<{
        appName: string;
        windowTitle: string;
        url?: string;
        domain?: string;
        timestamp: string;
    }>;
    captureScreenshot: () => Promise<string | null>;
    transcribeAudio: (audioBuffer: ArrayBuffer) => Promise<string>;
    ingestCapture: (data: {
        transcript: string;
        appName: string;
        windowTitle: string;
        url?: string;
        domain?: string;
        screenshotPath: string | null;
        timestamp: string;
    }) => Promise<string>;
    hideOverlay: () => void;
    completeOnboarding: () => void;
    getSettings: () => Promise<{ hasCompletedOnboarding: boolean }>;
    getActiveCount: () => Promise<number>;
    resurfaceAction: (action: string, loopId: string, extra?: string) => void;
    hideResurface: () => void;
    // Dashboard
    getLoops: () => Promise<LoopItem[]>;
    dashboardDelete: (loopId: string) => void;
    dashboardArchive: (loopId: string) => void;
    hideDashboard: () => void;
    onDashboardRefresh: (callback: () => void) => () => void;
    // Event listeners
    onCaptureStart: (callback: () => void) => () => void;
    onCaptureStop: (callback: () => void) => () => void;
    onTextInput: (callback: (context: any) => void) => () => void;
    onResurfaceShow: (callback: (data: ResurfaceData) => void) => () => void;
}

declare global {
    interface Window {
        loopAPI: LoopAPI;
    }
}
