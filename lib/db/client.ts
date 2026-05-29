import Database from "better-sqlite3";
import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";

const DB_PATH = join(process.cwd(), "data", "patrimoine.db");

type DatabaseInstance = Database.Database;

declare global {
  var patrimoineDb: DatabaseInstance | undefined;
}

export function getDatabasePath(): string {
  return DB_PATH;
}

export function getDb(): DatabaseInstance {
  if (globalThis.patrimoineDb) {
    return globalThis.patrimoineDb;
  }

  mkdirSync(dirname(DB_PATH), { recursive: true });
  const db = new Database(DB_PATH);
  db.pragma("foreign_keys = ON");
  globalThis.patrimoineDb = db;
  return db;
}
