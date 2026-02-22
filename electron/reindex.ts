import { getActiveLoops } from './database';
import { generateContextEmbedding, generateContentEmbedding, extractKeywords } from './embeddings';
import { storeContextVector, storeContentVector, initVectorStore } from './vectorStore';
import fs from 'fs';
import path from 'path';
import { app } from 'electron';

/**
 * Rebuild all vector embeddings from SQLite data.
 * Called on startup to ensure vectors are fresh after code changes.
 * Deletes old LanceDB data and re-generates from SQLite source of truth.
 */
export async function reindexAllVectors(): Promise<void> {
    // 1. Delete old LanceDB data (SQLite is the source of truth)
    const lanceDir = path.join(app.getPath('userData'), 'lance_db');
    if (fs.existsSync(lanceDir)) {
        fs.rmSync(lanceDir, { recursive: true, force: true });
        console.log('[Loop] Cleared old vector data for re-indexing');
    }

    // 2. Re-initialize vector store (creates fresh tables)
    await initVectorStore();

    // 3. Get all active captures from SQLite
    const loops = getActiveLoops();
    if (loops.length === 0) {
        console.log('[Loop] No captures to re-index');
        return;
    }

    console.log(`[Loop] Re-indexing ${loops.length} captures with dual vectors...`);

    let success = 0;
    for (const loop of loops) {
        try {
            const keywords = extractKeywords(loop.transcript);
            const metadata = {
                app_name: loop.app_name,
                window_title: loop.window_title,
                transcript: loop.transcript,
                keywords: keywords.join(','),
                created_at: loop.created_at,
            };

            // Generate both embeddings
            const [contextVector, contentVector] = await Promise.all([
                generateContextEmbedding(loop.app_name, loop.window_title),
                generateContentEmbedding(loop.transcript),
            ]);

            // Store both
            await Promise.all([
                storeContextVector(loop.id, contextVector, metadata),
                storeContentVector(loop.id, contentVector, metadata),
            ]);

            success++;
        } catch (error) {
            console.error(`[Loop] Failed to re-index ${loop.id}:`, error);
        }
    }

    console.log(`[Loop] Re-indexed ${success}/${loops.length} captures successfully`);
}
