import Database from 'better-sqlite3';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { closeDb, getDb } from '../../lib/db/client';
import {
  assertSafeBackupFilename,
  createManualBackup,
  getBackupOverview,
  restoreBackup,
} from './backup-service';

describe('backup service', () => {
  let tmp: string;

  beforeEach(() => {
    tmp = mkdtempSync(join(tmpdir(), 'patrimoine-backup-'));
    process.env.PATRIMOINE_DB_PATH = join(tmp, 'data', 'patrimoine.db');
    closeDb();

    const db = getDb();
    db.exec('CREATE TABLE marker (value TEXT NOT NULL)');
    db.prepare("INSERT INTO marker (value) VALUES ('before')").run();
  });

  afterEach(() => {
    closeDb();
    delete process.env.PATRIMOINE_DB_PATH;
    rmSync(tmp, { recursive: true, force: true });
  });

  it('creates and lists timestamped backups', () => {
    const backup = createManualBackup(new Date('2026-06-06T10:30:45Z'));
    const overview = getBackupOverview();

    expect(backup.filename).toBe('patrimoine-20260606-103045.db');
    expect(overview.databasePath).toBe(join(tmp, 'data', 'patrimoine.db'));
    expect(overview.backups.map((item) => item.filename)).toEqual([backup.filename]);
    expect(overview.backups[0].sizeBytes).toBeGreaterThan(0);
  });

  it('restores only safe filenames from the backup directory', () => {
    const backup = createManualBackup(new Date('2026-06-06T10:30:45Z'));
    getDb().prepare("UPDATE marker SET value = 'after'").run();

    restoreBackup(backup.filename);

    const restored = new Database(process.env.PATRIMOINE_DB_PATH as string)
      .prepare('SELECT value FROM marker')
      .get() as { value: string };
    expect(restored.value).toBe('before');
  });

  it('rejects path traversal during restore', () => {
    expect(() => assertSafeBackupFilename('../patrimoine-20260606-103045.db')).toThrow(
      'Sauvegarde invalide.'
    );
  });
});
