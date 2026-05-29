import { getDatabasePath } from "@/lib/db/client";
import { migrateDatabase } from "@/lib/db/migrations";

migrateDatabase();
console.log(`SQLite database ready at ${getDatabasePath()}`);
