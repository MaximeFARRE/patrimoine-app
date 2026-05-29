import { getDb } from "@/lib/db/client";
import { migrateDatabase } from "@/lib/db/migrations";

type ImportBatchRow = {
  id: number;
  source: string;
  imported_at: string;
  original_filename: string | null;
  row_count: number;
  status: string;
};

export type ImportBatchItem = {
  id: number;
  source: string;
  importedAt: string;
  filename: string;
  rowCount: number;
  status: string;
};

export function getRecentImportBatches(): ImportBatchItem[] {
  migrateDatabase();
  const rows = getDb()
    .prepare(
      `
      SELECT id, source, imported_at, original_filename, row_count, status
      FROM import_batches
      ORDER BY imported_at DESC, id DESC
      LIMIT 10
    `,
    )
    .all() as ImportBatchRow[];

  return rows.map((row) => ({
    id: row.id,
    source: row.source,
    importedAt: row.imported_at,
    filename: row.original_filename ?? "Fichier inconnu",
    rowCount: row.row_count,
    status: row.status,
  }));
}
