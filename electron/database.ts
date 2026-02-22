import initSqlJs, { Database as SqlJsDatabase } from 'sql.js';
import path from 'path';
import fs from 'fs';
import { app } from 'electron';

let db: SqlJsDatabase | null = null;
let dbPath = '';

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
  dismissed_until: string | null;
  show_count: number;
}

function saveDb() {
  if (!db) return;
  const data = db.export();
  const buffer = Buffer.from(data);
  fs.writeFileSync(dbPath, buffer);
}

export async function getDatabase(): Promise<SqlJsDatabase> {
  if (db) return db;

  dbPath = path.join(app.getPath('userData'), 'loop.db');

  const SQL = await initSqlJs();

  // Load existing database or create new one
  if (fs.existsSync(dbPath)) {
    const fileBuffer = fs.readFileSync(dbPath);
    db = new SQL.Database(fileBuffer);
  } else {
    db = new SQL.Database();
  }

  // Create the loops table
  db.run(`
    CREATE TABLE IF NOT EXISTS loops (
      id TEXT PRIMARY KEY,
      created_at DATETIME NOT NULL,
      status TEXT NOT NULL DEFAULT 'active',
      transcript TEXT NOT NULL,
      app_name TEXT NOT NULL,
      window_title TEXT NOT NULL,
      url TEXT,
      domain TEXT,
      screenshot_path TEXT,
      clarification TEXT,
      last_shown_at DATETIME,
      dismissed_until DATETIME,
      show_count INTEGER NOT NULL DEFAULT 0
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS app_settings (
      key TEXT PRIMARY KEY,
      value_json TEXT NOT NULL,
      updated_at DATETIME NOT NULL
    )
  `);

  const loopColumns = queryAll(`PRAGMA table_info(loops)`);
  const hasDismissedUntil = loopColumns.some((col) => col.name === 'dismissed_until');
  if (!hasDismissedUntil) {
    db.run(`ALTER TABLE loops ADD COLUMN dismissed_until DATETIME`);
  }

  db.run(`CREATE INDEX IF NOT EXISTS idx_loops_status ON loops(status)`);
  db.run(`CREATE INDEX IF NOT EXISTS idx_loops_app_name ON loops(app_name)`);
  db.run(`CREATE INDEX IF NOT EXISTS idx_loops_domain ON loops(domain)`);

  saveDb();
  console.log(`[Loop] Database initialized at ${dbPath}`);
  return db;
}

// Helper to get a single row as typed object
function rowToLoopItem(row: any): LoopItem {
  return {
    id: row.id,
    created_at: row.created_at,
    status: row.status,
    transcript: row.transcript,
    app_name: row.app_name,
    window_title: row.window_title,
    url: row.url,
    domain: row.domain,
    screenshot_path: row.screenshot_path,
    clarification: row.clarification,
    last_shown_at: row.last_shown_at,
    dismissed_until: row.dismissed_until,
    show_count: row.show_count,
  };
}

function queryAll(sql: string, params: any[] = []): any[] {
  if (!db) return [];
  const stmt = db.prepare(sql);
  stmt.bind(params);
  const results: any[] = [];
  while (stmt.step()) {
    results.push(stmt.getAsObject());
  }
  stmt.free();
  return results;
}

function queryOne(sql: string, params: any[] = []): any | undefined {
  const results = queryAll(sql, params);
  return results.length > 0 ? results[0] : undefined;
}

// ─── CRUD Operations ────────────────────────────────────────

export function insertLoop(item: Omit<LoopItem, 'show_count'>): void {
  if (!db) return;
  db.run(
    `INSERT INTO loops (id, created_at, status, transcript, app_name, window_title, url, domain, screenshot_path, clarification, last_shown_at, dismissed_until, show_count)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`,
    [item.id, item.created_at, item.status, item.transcript, item.app_name, item.window_title, item.url, item.domain, item.screenshot_path, item.clarification, item.last_shown_at, item.dismissed_until],
  );
  saveDb();
  console.log(`[Loop] Stored loop item: ${item.id}`);
}

export function getActiveLoops(): LoopItem[] {
  return queryAll(`SELECT * FROM loops WHERE status = 'active' ORDER BY created_at DESC`).map(rowToLoopItem);
}

export function getAllLoops(): LoopItem[] {
  return queryAll(`SELECT * FROM loops ORDER BY created_at DESC`).map(rowToLoopItem);
}

export function getLoopById(id: string): LoopItem | undefined {
  const row = queryOne(`SELECT * FROM loops WHERE id = ?`, [id]);
  return row ? rowToLoopItem(row) : undefined;
}

export function updateLoopStatus(id: string, status: 'active' | 'archived' | 'deleted'): void {
  if (!db) return;
  db.run(`UPDATE loops SET status = ? WHERE id = ?`, [status, id]);
  saveDb();
}

export function addClarification(id: string, text: string): void {
  if (!db) return;
  db.run(`UPDATE loops SET clarification = ? WHERE id = ?`, [text, id]);
  saveDb();
}

export function markShown(id: string): void {
  if (!db) return;
  db.run(
    `UPDATE loops SET last_shown_at = ?, dismissed_until = NULL, show_count = show_count + 1 WHERE id = ?`,
    [new Date().toISOString(), id],
  );
  saveDb();
}

export function setDismissedUntil(id: string, untilIso: string | null): void {
  if (!db) return;
  db.run(`UPDATE loops SET dismissed_until = ? WHERE id = ?`, [untilIso, id]);
  saveDb();
}

export function getAppSetting<T>(key: string): T | undefined {
  const row = queryOne(`SELECT value_json FROM app_settings WHERE key = ?`, [key]);
  if (!row?.value_json) return undefined;
  try {
    return JSON.parse(String(row.value_json)) as T;
  } catch (error) {
    console.error(`[Loop] Failed to parse app setting: ${key}`, error);
    return undefined;
  }
}

export function setAppSetting(key: string, value: unknown): void {
  if (!db) return;
  const nowIso = new Date().toISOString();
  const valueJson = JSON.stringify(value);
  db.run(
    `INSERT INTO app_settings (key, value_json, updated_at)
     VALUES (?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at`,
    [key, valueJson, nowIso],
  );
  saveDb();
}

export function getActiveLoopCount(): number {
  const row = queryOne(`SELECT COUNT(*) as count FROM loops WHERE status = 'active'`);
  return row ? row.count : 0;
}

export function getLoopsByContext(appName: string, domain?: string): LoopItem[] {
  if (domain) {
    return queryAll(`
      SELECT * FROM loops
      WHERE status = 'active'
        AND (app_name = ? OR domain = ?)
        AND (last_shown_at IS NULL OR last_shown_at < datetime('now', '-24 hours'))
      ORDER BY created_at DESC
    `, [appName, domain]).map(rowToLoopItem);
  }
  return queryAll(`
    SELECT * FROM loops
    WHERE status = 'active'
      AND app_name = ?
      AND (last_shown_at IS NULL OR last_shown_at < datetime('now', '-24 hours'))
    ORDER BY created_at DESC
  `, [appName]).map(rowToLoopItem);
}

export function closeDatabase(): void {
  if (db) {
    saveDb();
    db.close();
    db = null;
  }
}
