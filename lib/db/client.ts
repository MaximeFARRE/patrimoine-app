import Database from 'better-sqlite3';
import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';

type DatabaseInstance = Database.Database;

declare global {
  var patrimoineDb: DatabaseInstance | undefined;
}

export function getDatabasePath(): string {
  return process.env.PATRIMOINE_DB_PATH ?? join(process.cwd(), 'data', 'patrimoine.db');
}

export function getDb(): DatabaseInstance {
  if (globalThis.patrimoineDb) {
    return globalThis.patrimoineDb;
  }

  const dbPath = getDatabasePath();
  mkdirSync(dirname(dbPath), { recursive: true });
  const db = new Database(dbPath);
  db.pragma('foreign_keys = ON');
  globalThis.patrimoineDb = db;
  return db;
}

export function closeDb(): void {
  if (!globalThis.patrimoineDb) {
    return;
  }

  globalThis.patrimoineDb.close();
  globalThis.patrimoineDb = undefined;
}
