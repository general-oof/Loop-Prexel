import { generateContextEmbedding } from './embeddings';
import { findBestMatches, HybridMatch } from './vectorStore';
import { getLoopById, markShown, getActiveLoopCount } from './database';
import { BrowserWindow } from 'electron';

let heartbeatInterval: ReturnType<typeof setInterval> | null = null;
let lastAppName = '';
let lastWindowTitle = '';
let debounceTimer: ReturnType<typeof setTimeout> | null = null;
let overlayWindow: BrowserWindow | null = null;

const DEBOUNCE_MS = 2000;
const HEARTBEAT_POLL_MS = 4000;
const MATCH_THRESHOLD = 0.35;
const COOLDOWN_MINUTES = 5;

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

            // Skip if context hasn't changed
            if (currentApp === lastAppName && currentTitle === lastWindowTitle) {
                return;
            }

            console.log(`[Loop] Context changed: ${currentApp} — ${currentTitle.substring(0, 50)}`);
            lastAppName = currentApp;
            lastWindowTitle = currentTitle;

            // Debounce: wait after context change
            if (debounceTimer) clearTimeout(debounceTimer);

            debounceTimer = setTimeout(async () => {
                await checkForResurface(currentApp, currentTitle);
            }, DEBOUNCE_MS);
        } catch (error) {
            console.error('[Loop] Heartbeat poll error:', error);
        }
    }, HEARTBEAT_POLL_MS);
}

async function checkForResurface(appName: string, windowTitle: string) {
    try {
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
            if (loop.status !== 'active') continue;

            // Cooldown check
            if (loop.last_shown_at) {
                const lastShown = new Date(loop.last_shown_at).getTime();
                const minsSinceShown = (Date.now() - lastShown) / (1000 * 60);
                if (minsSinceShown < COOLDOWN_MINUTES) {
                    console.log(`[Loop] Cooldown: ${loop.id} shown ${minsSinceShown.toFixed(1)}m ago`);
                    continue;
                }
            }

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

        if (candidates.length === 0) return;

        const best = candidates[0];
        console.log(`[Loop] 🔔 Resurfacing: "${best.transcript.substring(0, 50)}..." (${best.matchBreakdown})`);

        // Mark as shown
        markShown(best.loopId);

        // Show the window
        if (overlayWindow && !overlayWindow.isDestroyed()) {
            overlayWindow.webContents.send('resurface:show', best);
            overlayWindow.show();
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
