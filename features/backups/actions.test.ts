import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { closeDb, getDb } from '../../lib/db/client';
import { createManualBackup, getBackupOverview } from './backup-service';
import { createBackupAction, restoreBackupAction } from './actions';

vi.mock('next/cache', () => ({
  revalidatePath: vi.fn(),
}));

describe('backup server actions', () => {
  let tmp: string;

  beforeEach(() => {
    tmp = mkdtempSync(join(tmpdir(), 'patrimoine-backup-actions-'));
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

  it('creates a manual backup', async () => {
    await createBackupAction();

    expect(getBackupOverview().backups).toHaveLength(1);
  });

  it('requires strong confirmation before restore', async () => {
    const backup = createManualBackup(new Date('2026-06-06T10:30:45Z'));
    const formData = new FormData();
    formData.append('filename', backup.filename);
    formData.append('confirmation', 'restaurer');

    await expect(restoreBackupAction(formData)).rejects.toThrow('Tape RESTAURER');
  });
});
