import { readFileSync } from "node:fs";
import { join } from "node:path";

import { getDb } from "./client";

export function migrateDatabase(): void {
  const schemaPath = join(process.cwd(), "lib", "db", "schema.sql");
  const schema = readFileSync(schemaPath, "utf8");
  getDb().exec(schema);
}
