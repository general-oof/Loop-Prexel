import path from 'path';
import { app } from 'electron';

// We use dynamic imports since @xenova/transformers is ESM
let pipeline: any = null;
let embedder: any = null;
let isInitializing = false;
let initPromise: Promise<void> | null = null;

const MODEL_NAME = 'Xenova/all-MiniLM-L6-v2';
const EMBEDDING_DIM = 384;

export { EMBEDDING_DIM };

// Known browser app names → strip their suffix from window titles
const BROWSER_NAMES: Record<string, string> = {
    'Brave Browser': ' - Brave',
    'Google Chrome': ' - Google Chrome',
    'Mozilla Firefox': ' — Mozilla Firefox',
    'Microsoft Edge': ' - Microsoft Edge',
    'Safari': ' - Safari',
    'Opera': ' - Opera',
    'Vivaldi': ' - Vivaldi',
    'Arc': ' - Arc',
};

/**
 * Parse a window title for browsers to extract the actual page/tab name.
 * "YouTube - Brave" → "YouTube"
 * "Dashboard - Brave" → "Dashboard"
 * "Enrique Neyra - YouTube - Brave" → "Enrique Neyra - YouTube"
 */
export function parseWindowTitle(appName: string, windowTitle: string): string {
    const suffix = BROWSER_NAMES[appName];
    if (suffix && windowTitle.endsWith(suffix)) {
        return windowTitle.slice(0, -suffix.length).trim();
    }
    return windowTitle;
}

async function initializeModel(): Promise<void> {
    if (embedder) return;
    if (initPromise) return initPromise;

    isInitializing = true;
    initPromise = (async () => {
        try {
            console.log('[Loop] Loading embedding model...');

            const cacheDir = path.join(app.getPath('userData'), 'models');
            const transformers = await import('@xenova/transformers');
            transformers.env.cacheDir = cacheDir;
            transformers.env.allowLocalModels = true;

            pipeline = transformers.pipeline;
            embedder = await pipeline('feature-extraction', MODEL_NAME, {
                quantized: true,
            });

            console.log('[Loop] Embedding model loaded successfully');
        } catch (error) {
            console.error('[Loop] Failed to load embedding model:', error);
            embedder = null;
            throw error;
        } finally {
            isInitializing = false;
        }
    })();

    return initPromise;
}

export async function generateEmbedding(text: string): Promise<number[]> {
    await initializeModel();

    if (!embedder) {
        throw new Error('Embedding model not initialized');
    }

    const result = await embedder(text, {
        pooling: 'mean',
        normalize: true,
    });

    return Array.from(result.data as Float32Array);
}

/**
 * Generate a CONTEXT embedding — captures WHERE the user was.
 * For browsers: uses the TAB TITLE (stripped of browser name) as primary signal.
 * For other apps: uses window title as primary, app name secondary.
 */
export async function generateContextEmbedding(
    appName: string,
    windowTitle: string,
): Promise<number[]> {
    const cleanTitle = parseWindowTitle(appName, windowTitle);

    // Weight the actual page/window title much more than the app name
    // "YouTube" matters way more than "Brave Browser"
    const contextString = `${cleanTitle} ${cleanTitle} ${appName}`;
    return generateEmbedding(contextString);
}

/**
 * Generate a CONTENT embedding — captures WHAT the user said.
 */
export async function generateContentEmbedding(
    transcript: string,
): Promise<number[]> {
    return generateEmbedding(transcript);
}

/**
 * Extract keywords from a transcript for keyword-based matching.
 */
export function extractKeywords(text: string): string[] {
    const STOP_WORDS = new Set([
        'i', 'me', 'my', 'we', 'our', 'you', 'your', 'he', 'she', 'it', 'they',
        'the', 'a', 'an', 'and', 'or', 'but', 'in', 'on', 'at', 'to', 'for',
        'of', 'with', 'by', 'is', 'are', 'was', 'were', 'be', 'been', 'being',
        'have', 'has', 'had', 'do', 'does', 'did', 'will', 'would', 'could',
        'should', 'may', 'might', 'shall', 'can', 'need', 'also', 'this', 'that',
        'these', 'those', 'from', 'about', 'into', 'through', 'just', 'not',
        'very', 'really', 'right', 'now', 'get', 'got', 'make', 'go', 'going',
        'want', 'thing', 'something', 'before', 'after', 'particular',
    ]);

    return text
        .toLowerCase()
        .replace(/[^a-z0-9\s-]/g, ' ')
        .split(/\s+/)
        .filter((w) => w.length > 2 && !STOP_WORDS.has(w))
        .filter((w, i, arr) => arr.indexOf(w) === i);
}

export async function warmupEmbeddings(): Promise<void> {
    try {
        await initializeModel();
        await generateEmbedding('warmup');
        console.log('[Loop] Embedding model warmed up');
    } catch (error) {
        console.error('[Loop] Failed to warm up embeddings:', error);
    }
}
