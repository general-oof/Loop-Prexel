import { insertLoop } from './database';
import { generateContextEmbedding, generateContentEmbedding, extractKeywords } from './embeddings';
import { storeContextVector, storeContentVector } from './vectorStore';

interface CaptureData {
    transcript: string;
    appName: string;
    windowTitle: string;
    url?: string;
    domain?: string;
    screenshotPath: string | null;
    timestamp: string;
}

export async function ingestCapture(data: CaptureData): Promise<string> {
    // Generate a unique ID
    const id = generateId();

    // Extract keywords from transcript for keyword-boost matching
    const keywords = extractKeywords(data.transcript);
    const keywordsStr = keywords.join(',');

    // 1. Store metadata in SQLite
    insertLoop({
        id,
        created_at: data.timestamp,
        status: 'active',
        transcript: data.transcript,
        app_name: data.appName,
        window_title: data.windowTitle,
        url: data.url || null,
        domain: data.domain || null,
        screenshot_path: data.screenshotPath,
        clarification: null,
        last_shown_at: null,
        dismissed_until: null,
    });

    // 2. Generate DUAL embeddings and store in LanceDB
    try {
        const metadata = {
            app_name: data.appName,
            window_title: data.windowTitle,
            transcript: data.transcript,
            keywords: keywordsStr,
            created_at: data.timestamp,
        };

        // Generate both embeddings in parallel
        const [contextVector, contentVector] = await Promise.all([
            generateContextEmbedding(data.appName, data.windowTitle),
            generateContentEmbedding(data.transcript),
        ]);

        // Store both vectors
        await Promise.all([
            storeContextVector(id, contextVector, metadata),
            storeContentVector(id, contentVector, metadata),
        ]);

        console.log(`[Loop] Dual-vector ingestion complete for ${id}`);
        console.log(`  transcript: "${data.transcript.substring(0, 60)}..."`);
        console.log(`  keywords: [${keywords.slice(0, 8).join(', ')}]`);
    } catch (error) {
        console.error(`[Loop] Vector embedding failed for ${id}:`, error);
        // Item is still stored in SQLite, just won't have semantic matching
    }

    return id;
}

function generateId(): string {
    const timestamp = Date.now().toString(36);
    const randomPart = Math.random().toString(36).substring(2, 8);
    return `loop_${timestamp}_${randomPart}`;
}
