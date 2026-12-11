import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { exportBackup, importBackup, parseBackup } from './backup';
import { XrcsDb } from './db';

describe('backup', () => {
  it('round-trips every table', async () => {
    const a = new XrcsDb('xrcs-test-a');
    await a.people.add({ id: 'p1', name: 'A', order: 0 });
    await a.sessions.add({ id: 's1', startedAt: 1, endedAt: 2, bodyWeights: { p1: 150 } });
    const backup = parseBackup(JSON.stringify(await exportBackup(a)));

    const b = new XrcsDb('xrcs-test-b');
    await b.people.add({ id: 'old', name: 'Old', order: 0 });
    await importBackup(backup, b);
    expect(await b.people.toArray()).toEqual([{ id: 'p1', name: 'A', order: 0 }]);
    expect((await b.sessions.get('s1'))?.bodyWeights).toEqual({ p1: 150 });
  });

  it('rejects files that are not backups', () => {
    expect(() => parseBackup('nope')).toThrow(/JSON/);
    expect(() => parseBackup('{"app":"other"}')).toThrow(/not an xrcs backup/);
    expect(() => parseBackup('{"app":"xrcs","schemaVersion":99,"tables":{}}')).toThrow(/not supported/);
    expect(() => parseBackup('{"app":"xrcs","schemaVersion":1,"tables":{"people":{}}}')).toThrow(
      /not a list/,
    );
  });
});
