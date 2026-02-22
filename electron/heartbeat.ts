import { generateContextEmbedding } from './embeddings';
import { findBestMatches, HybridMatch } from './vectorStore';
import { getLoopById, markShown, getActiveLoopCount, getLoopsByContext } from './database';
import { BrowserWindow } from 'electron';
import type { UserSettings } from './settingsTypes';

let heartbeatInterval: ReturnType<typeof setInterval> | null = null;
let lastAppName = '';
let lastWindowTitle = '';
let lastDomain = '';
let debounceTimer: ReturnType<typeof setTimeout> | null = null;
let overlayWindow: BrowserWindow | null = null;

const DEBOUNCE_MS = 2000;
const HEARTBEAT_POLL_MS = 4000;
const MATCH_THRESHOLD = 0.35;

const DEFAULT_SETTINGS: UserSettings = {
    reminder: {
        mode: 'daily',
        basis: 'clock',
        time: '10:00',
        lastTriggeredAt: null,
    },
    hotkeys: {
        capture: { keys: [], holdMs: 250 },
        dashboard: { keys: [] },
    },
    cooldowns: {
        afterCaptureMs: 60 * 1000,
        afterDismissMs: 30 * 60 * 1000,
        afterShownMs: 5 * 60 * 1000,
    },
    captureContext: {
        mode: 'current',
        customPlatform: '',
    },
};

let settingsProvider: () => UserSettings = () => DEFAULT_SETTINGS;
let reminderShownCallback: (() => void) | null = null;

interface ResurfaceCandidate {
    loopId: string;
    transcript: string;
    appName: string;
    windowTitle: string;
    createdAt: string;
    similarity: number;
    screenshotPath: string | null;
    clarification: string | null;
    matchBreakdown: string;
}

export function setOverlayWindowRef(win: BrowserWindow | null) {
    overlayWindow = win;
}

export function setHeartbeatSettingsProvider(provider: () => UserSettings) {
    settingsProvider = provider;
}

export function setHeartbeatReminderShownHandler(handler: () => void) {
    reminderShownCallback = handler;
}

const IGNORED_APPS = ['Electron', 'Loop', 'prexel-voice', 'Microsoft Text Input Application'];

export function startHeartbeat() {
    if (heartbeatInterval) return;

    console.log('[Loop] Context heartbeat started (dual-vector hybrid search)');

    heartbeatInterval = setInterval(async () => {
        try {
            // Get current active window
            const activeWin = await import('active-win');
            const win = await activeWin.default();

            if (!win) return;

            // Ignore our own windows to prevent feedback loops
            if (IGNORED_APPS.includes(win.owner.name)) return;

            const currentApp = win.owner.name;
            const currentTitle = win.title;
            const currentDomain = typeof (win as any).url === 'string'
                ? safelyGetDomain((win as any).url)
                : undefined;

            // Skip if context hasn't changed
            if (currentApp === lastAppName && currentTitle === lastWindowTitle && (currentDomain || '') === lastDomain) {
                return;
            }

            console.log(`[Loop] Context changed: ${currentApp} — ${currentTitle.substring(0, 50)}`);
            lastAppName = currentApp;
            lastWindowTitle = currentTitle;
            lastDomain = currentDomain || '';

            // Debounce: wait after context change
            if (debounceTimer) clearTimeout(debounceTimer);

            debounceTimer = setTimeout(async () => {
                await checkForResurface(currentApp, currentTitle, currentDomain);
            }, DEBOUNCE_MS);
        } catch (error) {
            console.error('[Loop] Heartbeat poll error:', error);
        }
    }, HEARTBEAT_POLL_MS);
}

function safelyGetDomain(url: string): string | undefined {
    try {
        return new URL(url).hostname;
    } catch {
        return undefined;
    }
}

function isLoopEligibleByCooldown(loop: ReturnType<typeof getLoopById>, settings: UserSettings): boolean {
    if (!loop) return false;
    if (loop.status !== 'active') return false;

    const createdAtMs = new Date(loop.created_at).getTime();
    if (!Number.isNaN(createdAtMs)) {
        const ageMs = Date.now() - createdAtMs;
        if (ageMs < settings.cooldowns.afterCaptureMs) {
            console.log(
                `[Loop] Skip ${loop.id}: capture cooldown ${Math.ceil((settings.cooldowns.afterCaptureMs - ageMs) / 1000)}s remaining`,
            );
            return false;
        }
    }

    if (loop.dismissed_until) {
        const dismissedUntilMs = new Date(loop.dismissed_until).getTime();
        if (!Number.isNaN(dismissedUntilMs) && Date.now() < dismissedUntilMs) {
            console.log(
                `[Loop] Skip ${loop.id}: dismissed until ${loop.dismissed_until}`,
            );
            return false;
        }
    }

    if (loop.last_shown_at) {
        const lastShown = new Date(loop.last_shown_at).getTime();
        const elapsedMs = Date.now() - lastShown;
        if (elapsedMs < settings.cooldowns.afterShownMs) {
            console.log(
                `[Loop] Skip ${loop.id}: shown cooldown ${Math.ceil((settings.cooldowns.afterShownMs - elapsedMs) / 1000)}s remaining`,
            );
            return false;
        }
    }

    return true;
}

async function checkForResurface(appName: string, windowTitle: string, domain?: string) {
    try {
        const settings = settingsProvider();

        const activeCount = getActiveLoopCount();
        if (activeCount === 0) return;

        // Generate embedding for current context (app + window title)
        const queryVector = await generateContextEmbedding(appName, windowTitle);

        // Hybrid search: check both context AND content vector tables
        const matches = await findBestMatches(queryVector, windowTitle, 5, MATCH_THRESHOLD);

        console.log(`[Loop] Hybrid search: ${matches.length} matches for "${appName}" (${activeCount} active)`);
        for (const m of matches) {
            console.log(`  ${m.id}: score=${m.finalScore.toFixed(3)} (ctx=${m.contextSimilarity.toFixed(3)}, cnt=${m.contentSimilarity.toFixed(3)}, kw=+${m.keywordBoost.toFixed(3)}) "${m.transcript.substring(0, 40)}"`);
        }

        if (matches.length === 0) return;

        // Filter through SQLite for status + cooldown
        const candidates: ResurfaceCandidate[] = [];

        for (const match of matches) {
            const loop = getLoopById(match.id);
            if (!loop) continue;
            if (!isLoopEligibleByCooldown(loop, settings)) continue;

            // Build match breakdown for logging
            const parts: string[] = [];
            if (match.contextSimilarity > 0.3) parts.push(`context: ${(match.contextSimilarity * 100).toFixed(0)}%`);
            if (match.contentSimilarity > 0.3) parts.push(`content: ${(match.contentSimilarity * 100).toFixed(0)}%`);
            if (match.keywordBoost > 0) parts.push(`keyword: +${(match.keywordBoost * 100).toFixed(0)}%`);

            candidates.push({
                loopId: loop.id,
                transcript: loop.transcript,
                appName: loop.app_name,
                windowTitle: loop.window_title,
                createdAt: loop.created_at,
                similarity: match.finalScore,
                screenshotPath: loop.screenshot_path,
                clarification: loop.clarification,
                matchBreakdown: parts.join(' + ') || `score: ${(match.finalScore * 100).toFixed(0)}%`,
            });
        }

        if (candidates.length === 0) {
            // Fallback path: exact context matching (same app/domain), independent of vector quality.
            const exactContextMatches = getLoopsByContext(appName, domain)
                .filter((loop) => isLoopEligibleByCooldown(loop, settings));

            if (exactContextMatches.length > 0) {
                const fallback = exactContextMatches[0];
                candidates.push({
                    loopId: fallback.id,
                    transcript: fallback.transcript,
                    appName: fallback.app_name,
                    windowTitle: fallback.window_title,
                    createdAt: fallback.created_at,
                    similarity: 0,
                    screenshotPath: fallback.screenshot_path,
                    clarification: fallback.clarification,
                    matchBreakdown: domain
                        ? `exact context: ${appName} + ${domain}`
                        : `exact context: ${appName}`,
                });
                console.log(`[Loop] Fallback context match used for ${fallback.id}`);
            }
        }

        if (candidates.length === 0) return;

        const best = candidates[0];
        console.log(`[Loop] 🔔 Resurfacing: "${best.transcript.substring(0, 50)}..." (${best.matchBreakdown})`);

        // Mark as shown
        markShown(best.loopId);

        // Show the window
        if (overlayWindow && !overlayWindow.isDestroyed()) {
            overlayWindow.webContents.send('resurface:show', best);
            overlayWindow.show();
            reminderShownCallback?.();
            console.log('[Loop] Resurface window shown');
        } else {
            console.log('[Loop] Resurface window not available!');
        }
    } catch (error) {
        console.error('[Loop] Heartbeat check failed:', error);
    }
}

export function stopHeartbeat() {
    if (heartbeatInterval) {
        clearInterval(heartbeatInterval);
        heartbeatInterval = null;
    }
    if (debounceTimer) {
        clearTimeout(debounceTimer);
        debounceTimer = null;
    }
    console.log('[Loop] Context heartbeat stopped');
}

function parseLocalTime(time: string): { hours: number; minutes: number } {
    const [hoursStr, minutesStr] = time.split(':');
    const hours = Number(hoursStr);
    const minutes = Number(minutesStr);
    if (
        Number.isFinite(hours)
        && Number.isFinite(minutes)
        && hours >= 0
        && hours <= 23
        && minutes >= 0
        && minutes <= 59
    ) {
        return { hours, minutes };
    }
    return { hours: 10, minutes: 0 };
}

function atLocalTime(base: Date, time: string): Date {
    const { hours, minutes } = parseLocalTime(time);
    return new Date(
        base.getFullYear(),
        base.getMonth(),
        base.getDate(),
        hours,
        minutes,
        0,
        0,
    );
}

function getIntervalMs(mode: UserSettings['reminder']['mode']): number {
    if (mode === 'every2days') return 2 * 24 * 60 * 60 * 1000;
    return 24 * 60 * 60 * 1000;
}

function isScheduleDue(settings: UserSettings): boolean {
    const { reminder } = settings;

    if (reminder.mode === 'never') {
        return false;
    }

    const now = new Date();

    if (reminder.basis === 'uptime') {
        if (!reminder.lastTriggeredAt) return true;
        const lastMs = new Date(reminder.lastTriggeredAt).getTime();
        if (Number.isNaN(lastMs)) return true;
        return Date.now() - lastMs >= getIntervalMs(reminder.mode);
    }

    if (!reminder.lastTriggeredAt) {
        const firstDue = atLocalTime(now, reminder.time);
        return now.getTime() >= firstDue.getTime();
    }

    const lastTriggered = new Date(reminder.lastTriggeredAt);
    if (Number.isNaN(lastTriggered.getTime())) {
        const fallbackDue = atLocalTime(now, reminder.time);
        return now.getTime() >= fallbackDue.getTime();
    }

    const due = atLocalTime(lastTriggered, reminder.time);
    due.setDate(due.getDate() + (reminder.mode === 'every2days' ? 2 : 1));
    return now.getTime() >= due.getTime();
}
