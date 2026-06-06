import { copyFileSync, existsSync, mkdirSync, readdirSync, statSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';

import { closeDb, getDatabasePath, getDb } from '../../lib/db/client';

const BACKUP_PREFIX = 'patrimoine-';
const BACKUP_EXTENSION = '.db';

export type BackupItem = {
  filename: string;
  path: string;
  createdAt: string;
  sizeBytes: number;
};

export type BackupOverview = {
  databasePath: string;
  backupDirectory: string;
  backups: BackupItem[];
};

export function getBackupDirectory(): string {
  return join(dirname(getDatabasePath()), 'backups');
}

export function getBackupOverview(): BackupOverview {
  return {
    databasePath: getDatabasePath(),
    backupDirectory: getBackupDirectory(),
    backups: listBackups(),
  };
}

export function listBackups(): BackupItem[] {
  const backupDirectory = getBackupDirectory();
  if (!existsSync(backupDirectory)) {
    return [];
  }

  return readdirSync(backupDirectory)
    .filter(isBackupFilename)
    .map((filename) => {
      const path = join(backupDirectory, filename);
      const stats = statSync(path);

      return {
        filename,
        path,
        createdAt: stats.mtime.toISOString(),
        sizeBytes: stats.size,
      };
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function createManualBackup(now = new Date()): BackupItem {
  const databasePath = getDatabasePath();
  mkdirSync(dirname(databasePath), { recursive: true });
  mkdirSync(getBackupDirectory(), { recursive: true });

  getDb().pragma('wal_checkpoint(TRUNCATE)');

  if (!existsSync(databasePath)) {
    throw new Error("La base locale n'existe pas encore.");
  }

  const filename = `${BACKUP_PREFIX}${toTimestamp(now)}${BACKUP_EXTENSION}`;
  const backupPath = join(getBackupDirectory(), filename);
  copyFileSync(databasePath, backupPath);

  const stats = statSync(backupPath);
  return {
    filename,
    path: backupPath,
    createdAt: stats.mtime.toISOString(),
    sizeBytes: stats.size,
  };
}

export function restoreBackup(filename: string): BackupItem {
  const safeFilename = assertSafeBackupFilename(filename);
  const backupPath = join(getBackupDirectory(), safeFilename);

  if (!existsSync(backupPath)) {
    throw new Error("Cette sauvegarde n'existe pas.");
  }

  const databasePath = getDatabasePath();
  mkdirSync(dirname(databasePath), { recursive: true });
  closeDb();
  copyFileSync(backupPath, databasePath);

  return toBackupItem(safeFilename, backupPath);
}

export function assertSafeBackupFilename(filename: string): string {
  const safeFilename = basename(filename);

  if (safeFilename !== filename || !isBackupFilename(safeFilename)) {
    throw new Error('Sauvegarde invalide.');
  }

  return safeFilename;
}

function isBackupFilename(filename: string): boolean {
  return (
    filename.startsWith(BACKUP_PREFIX) &&
    filename.endsWith(BACKUP_EXTENSION) &&
    /^patrimoine-\d{8}-\d{6}\.db$/.test(filename)
  );
}

function toBackupItem(filename: string, path: string): BackupItem {
  const stats = statSync(path);
  return {
    filename,
    path,
    createdAt: stats.mtime.toISOString(),
    sizeBytes: stats.size,
  };
}

function toTimestamp(date: Date): string {
  const compact = date.toISOString().replaceAll('-', '').replaceAll(':', '');
  return `${compact.slice(0, 8)}-${compact.slice(9, 15)}`;
}
