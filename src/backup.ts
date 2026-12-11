import { db, TABLES, type TableName, type XrcsDb } from './db';

export const BACKUP_APP = 'xrcs';
export const SCHEMA_VERSION = 1;

export interface Backup {
  app: typeof BACKUP_APP;
  schemaVersion: number;
  exportedAt: string;
  tables: Record<TableName, unknown[]>;
}

export async function exportBackup(database: XrcsDb = db): Promise<Backup> {
  const tables = {} as Record<TableName, unknown[]>;
  await database.transaction('r', TABLES, async () => {
    for (const t of TABLES) tables[t] = await database.table(t).toArray();
  });
  return { app: BACKUP_APP, schemaVersion: SCHEMA_VERSION, exportedAt: new Date().toISOString(), tables };
}

/** Throws a readable error if the file is not an xrcs backup this version can read. */
export function parseBackup(text: string): Backup {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error('This file is not valid JSON.');
  }
  if (typeof data !== 'object' || data === null) throw new Error('This file is not an xrcs backup.');
  const b = data as Partial<Backup>;
  if (b.app !== BACKUP_APP) throw new Error('This file is not an xrcs backup.');
  if (b.schemaVersion !== SCHEMA_VERSION) {
    throw new Error(
      `Backup version ${String(b.schemaVersion)} is not supported (expected ${SCHEMA_VERSION}).`,
    );
  }
  if (typeof b.tables !== 'object' || b.tables === null) throw new Error('The backup has no tables.');
  for (const t of TABLES) {
    const rows = (b.tables as Record<string, unknown>)[t] ?? [];
    if (!Array.isArray(rows)) throw new Error(`Table "${t}" is not a list.`);
    if (!rows.every((r) => typeof r === 'object' && r !== null))
      throw new Error(`Table "${t}" has bad rows.`);
  }
  return b as Backup;
}

/** Replaces every table with the backup's contents, all or nothing. */
export async function importBackup(backup: Backup, database: XrcsDb = db): Promise<void> {
  await database.transaction('rw', TABLES, async () => {
    for (const t of TABLES) {
      const table = database.table(t);
      await table.clear();
      await table.bulkAdd(backup.tables[t] ?? []);
    }
  });
}

export function downloadBackup(backup: Backup): void {
  const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `xrcs-backup-${backup.exportedAt.slice(0, 10)}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
