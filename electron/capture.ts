import screenshot from 'screenshot-desktop';
import path from 'path';
import fs from 'fs';
import { app } from 'electron';

interface CaptureContext {
    appName: string;
    windowTitle: string;
    url?: string;
    domain?: string;
    timestamp: string;
}

export async function captureContext(): Promise<CaptureContext> {
    try {
        // active-win is ESM-only, so we use dynamic import
        const activeWin = await import('active-win');
        const win = await activeWin.default();

        if (!win) {
            return {
                appName: 'Unknown',
                windowTitle: 'Unknown',
                timestamp: new Date().toISOString(),
            };
        }

        const context: CaptureContext = {
            appName: win.owner.name,
            windowTitle: win.title,
            timestamp: new Date().toISOString(),
        };

        // Extract URL if available (some window types include it)
        const winAny = win as unknown as Record<string, unknown>;
        if (typeof winAny.url === 'string' && winAny.url) {
            context.url = winAny.url;
            try {
                context.domain = new URL(winAny.url).hostname;
            } catch {
                // Invalid URL, skip
            }
        }

        return context;
    } catch (error) {
        console.error('[Loop] Failed to capture context:', error);
        return {
            appName: 'Unknown',
            windowTitle: 'Unknown',
            timestamp: new Date().toISOString(),
        };
    }
}

export async function captureScreenshot(): Promise<string | null> {
    try {
        const screenshotsDir = path.join(app.getPath('userData'), 'screenshots');

        if (!fs.existsSync(screenshotsDir)) {
            fs.mkdirSync(screenshotsDir, { recursive: true });
        }

        const filename = `capture-${Date.now()}.png`;
        const filepath = path.join(screenshotsDir, filename);

        const imgBuffer = await screenshot({ format: 'png' });
        fs.writeFileSync(filepath, imgBuffer);

        console.log(`[Loop] Screenshot saved: ${filepath}`);
        return filepath;
    } catch (error) {
        console.error('[Loop] Failed to capture screenshot:', error);
        return null;
    }
}
