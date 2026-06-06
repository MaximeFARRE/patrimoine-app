import Database from 'better-sqlite3';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { getScopeSelectorData } from '../scope/queries';
import { createPersonAction, deletePersonAction, renamePersonAction } from './actions';

vi.mock('next/cache', () => ({
  revalidatePath: vi.fn(),
}));

describe('people server actions', () => {
  let db: Database.Database;

  beforeEach(() => {
    db = new Database(':memory:');
    const schema = readFileSync(join(process.cwd(), 'lib', 'db', 'schema.sql'), 'utf8');
    db.exec(schema);
    globalThis.patrimoineDb = db;
  });

  it('creates and renames a person', async () => {
    await createPersonAction(formData({ displayName: 'Alice' }));
    await renamePersonAction(1, formData({ displayName: 'Alice Martin' }));

    const rows = db.prepare('SELECT display_name FROM persons').all();

    expect(rows).toEqual([{ display_name: 'Alice Martin' }]);
  });

  it('exposes created people as scope options', async () => {
    await createPersonAction(formData({ displayName: 'Alice' }));

    expect(getScopeSelectorData('person:1').options).toEqual([
      { label: 'Famille complète', value: 'family' },
      { label: 'Alice', value: 'person:1' },
    ]);
  });

  it('rejects duplicate display names', async () => {
    db.prepare("INSERT INTO persons (id, display_name) VALUES (1, 'Alice')").run();

    await expect(createPersonAction(formData({ displayName: 'alice' }))).rejects.toThrow(
      'Une personne porte deja ce nom.'
    );
  });

  it('deletes an unused person', async () => {
    db.prepare("INSERT INTO persons (id, display_name) VALUES (1, 'Alice')").run();

    await deletePersonAction(1);

    expect(db.prepare('SELECT id FROM persons').all()).toHaveLength(0);
  });

  it('blocks deletion when the person owns data', async () => {
    db.prepare("INSERT INTO persons (id, display_name) VALUES (1, 'Alice')").run();
    db.prepare(
      `
      INSERT INTO accounts (id, person_id, name, account_type, currency)
      VALUES (10, 1, 'Compte Alice', 'checking', 'EUR')
      `
    ).run();

    await expect(deletePersonAction(1)).rejects.toThrow(
      "Impossible de supprimer cette personne tant qu'elle possede des comptes ou transactions."
    );
  });
});

function formData(values: { displayName: string }) {
  const data = new FormData();
  data.append('displayName', values.displayName);
  return data;
}
