import * as lancedb from 'vectordb';
import path from 'path';
import { app } from 'electron';
import { EMBEDDING_DIM } from './embeddings';

let db: lancedb.Connection | null = null;
let contextTable: lancedb.Table | null = null;
let contentTable: lancedb.Table | null = null;

const CONTEXT_TABLE = 'context_vectors';
const CONTENT_TABLE = 'content_vectors';

interface VectorRecord {
    id: string;
    vector: number[];
    app_name: string;
    window_title: string;
    transcript: string;
    keywords: string; // comma-separated keywords
    created_at: string;
}

async function getConnection(): Promise<lancedb.Connection> {
    if (db) return db;

    const dbPath = path.join(app.getPath('userData'), 'lance_db');
    db = await lancedb.connect(dbPath);
    console.log(`[Loop] LanceDB connected at ${dbPath}`);
    return db;
}

async function ensureTable(tableName: string): Promise<lancedb.Table> {
    const connection = await getConnection();

    try {
        const tables = await connection.tableNames();
        if (tables.includes(tableName)) {
            return await connection.openTable(tableName);
        }
    } catch {
        // Table doesn't exist, create below
    }

    // Create with dummy record
    const dummy: VectorRecord = {
        id: '_init_',
        vector: new Array(EMBEDDING_DIM).fill(0),
        app_name: '',
        window_title: '',
        transcript: '',
        keywords: '',
        created_at: new Date().toISOString(),
    };

    return await connection.createTable(tableName, [dummy]);
}

async function getContextTable(): Promise<lancedb.Table> {
    if (contextTable) return contextTable;
    contextTable = await ensureTable(CONTEXT_TABLE);
    return contextTable;
}

async function getContentTable(): Promise<lancedb.Table> {
    if (contentTable) return contentTable;
    contentTable = await ensureTable(CONTENT_TABLE);
    return contentTable;
}

// ─── Store ──────────────────────────────────────────────────

export async function storeContextVector(
    id: string,
    vector: number[],
    metadata: {
        app_name: string;
        window_title: string;
        transcript: string;
        keywords: string;
        created_at: string;
    },
): Promise<void> {
    const tbl = await getContextTable();
    await tbl.add([{ id, vector, ...metadata }]);
}

export async function storeContentVector(
    id: string,
    vector: number[],
    metadata: {
        app_name: string;
        window_title: string;
        transcript: string;
        keywords: string;
        created_at: string;
    },
): Promise<void> {
    const tbl = await getContentTable();
    await tbl.add([{ id, vector, ...metadata }]);
}

// ─── Search ─────────────────────────────────────────────────

export interface SimilarResult {
    id: string;
    app_name: string;
    window_title: string;
    transcript: string;
    keywords: string;
    created_at: string;
    _distance: number;
    source: 'context' | 'content';
}

async function searchTable(
    tbl: lancedb.Table,
    queryVector: number[],
    limit: number,
    source: 'context' | 'content',
): Promise<SimilarResult[]> {
    const results = await tbl
        .search(queryVector)
        .limit(limit)
        .execute();

    const typed = results as unknown as (VectorRecord & { _distance: number })[];
    return typed
        .filter((r) => r.id !== '_init_')
        .map((r) => ({
            id: r.id,
            app_name: r.app_name,
            window_title: r.window_title,
            transcript: r.transcript,
            keywords: r.keywords || '',
            created_at: r.created_at,
            _distance: r._distance,
            source,
        }));
}

export interface HybridMatch {
    id: string;
    app_name: string;
    window_title: string;
    transcript: string;
    keywords: string;
    created_at: string;
    contextSimilarity: number;
    contentSimilarity: number;
    keywordBoost: number;
    finalScore: number;
}

/**
 * Hybrid search across both context and content vector tables.
 * Combines scores and applies keyword boosting.
 */
export async function findBestMatches(
    queryVector: number[],
    currentWindowTitle: string,
    limit: number = 5,
    threshold: number = 0.35,
): Promise<HybridMatch[]> {
    const ctxTable = await getContextTable();
    const cntTable = await getContentTable();

    // Search both tables in parallel
    const [contextResults, contentResults] = await Promise.all([
        searchTable(ctxTable, queryVector, limit * 2, 'context'),
        searchTable(cntTable, queryVector, limit * 2, 'content'),
    ]);

    // Build a combined score map by ID
    const scoreMap = new Map<string, {
        contextSim: number;
        contentSim: number;
        record: SimilarResult;
    }>();

    for (const r of contextResults) {
        const sim = Math.max(0, Math.min(1, 1 - r._distance));
        scoreMap.set(r.id, {
            contextSim: sim,
            contentSim: 0,
            record: r,
        });
    }

    for (const r of contentResults) {
        const sim = Math.max(0, Math.min(1, 1 - r._distance));
        const existing = scoreMap.get(r.id);
        if (existing) {
            existing.contentSim = sim;
        } else {
            scoreMap.set(r.id, {
                contextSim: 0,
                contentSim: sim,
                record: r,
            });
        }
    }

    // Calculate hybrid scores with keyword boosting
    const titleLower = currentWindowTitle.toLowerCase();
    const matches: HybridMatch[] = [];

    for (const [id, entry] of scoreMap) {
        // Keyword boost: check if transcript keywords appear in window title
        let keywordBoost = 0;
        if (entry.record.keywords) {
            const keywords = entry.record.keywords.split(',');
            const matchCount = keywords.filter((kw) => titleLower.includes(kw.trim())).length;
            keywordBoost = Math.min(matchCount * 0.08, 0.25); // up to +0.25
        }

        // Hybrid score: best of (context, discounted content) + keyword boost
        const contextScore = entry.contextSim;
        const contentScore = entry.contentSim > 0.2 ? entry.contentSim * 0.85 : 0;
        const finalScore = Math.max(contextScore, contentScore) + keywordBoost;

        if (finalScore >= threshold) {
            matches.push({
                id,
                app_name: entry.record.app_name,
                window_title: entry.record.window_title,
                transcript: entry.record.transcript,
                keywords: entry.record.keywords,
                created_at: entry.record.created_at,
                contextSimilarity: entry.contextSim,
                contentSimilarity: entry.contentSim,
                keywordBoost,
                finalScore,
            });
        }
    }

    // Sort by final score descending
    matches.sort((a, b) => b.finalScore - a.finalScore);

    return matches.slice(0, limit);
}

// ─── Legacy compat ──────────────────────────────────────────

export async function storeVector(
    id: string,
    vector: number[],
    metadata: {
        app_name: string;
        window_title: string;
        transcript: string;
        created_at: string;
    },
): Promise<void> {
    await storeContextVector(id, vector, { ...metadata, keywords: '' });
}

export async function findSimilar(
    queryVector: number[],
    limit: number = 5,
    threshold: number = 0.40,
): Promise<SimilarResult[]> {
    const ctxTable = await getContextTable();
    const results = await searchTable(ctxTable, queryVector, limit, 'context');
    return results.filter((r) => (1 - r._distance) >= threshold);
}

// ─── Init ───────────────────────────────────────────────────

export async function initVectorStore(): Promise<void> {
    await getContextTable();
    await getContentTable();
    console.log('[Loop] Vector store initialized (dual tables: context + content)');
}
