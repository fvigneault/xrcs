import { useEffect, useState } from 'preact/hooks';
import { addExercise, createPeople, moveExercise, saveSettings } from '../actions';
import { downloadBackup, exportBackup, importBackup, parseBackup } from '../backup';
import type { AppData } from '../data';
import { db } from '../db';
import { go } from '../hooks';
import { Header, Stepper } from '../ui';

function ImportButton(props: { label: string; onDone?: () => void }) {
  const [error, setError] = useState<string | null>(null);
  const onFile = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    try {
      const backup = parseBackup(await file.text());
      const counts = `${backup.tables.exercises.length} exercises, ${backup.tables.sessions.length} sessions`;
      if (!confirm(`Replace everything on this phone with this backup (${counts})?`)) return;
      await importBackup(backup);
      props.onDone?.();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };
  return (
    <>
      <label class="button">
        {props.label}
        <input
          type="file"
          accept="application/json,.json"
          hidden
          onChange={(e) => {
            void onFile(e.currentTarget.files?.[0]);
            e.currentTarget.value = '';
          }}
        />
      </label>
      {error && <p class="warn small">{error}</p>}
    </>
  );
}

interface StorageStatus {
  persisted: boolean | null;
  usage: string;
}

async function readStorage(): Promise<StorageStatus> {
  const persisted = (await navigator.storage?.persisted?.()) ?? null;
  const est = await navigator.storage?.estimate?.();
  return { persisted, usage: est?.usage === undefined ? '' : `${Math.round(est.usage / 1024)} KB used` };
}

function useStorageStatus() {
  const [status, setStatus] = useState<StorageStatus>({ persisted: null, usage: '' });
  useEffect(() => {
    void readStorage().then(setStatus);
  }, []);
  const request = async () => {
    await navigator.storage?.persist?.();
    setStatus(await readStorage());
  };
  return { ...status, request };
}

export function SettingsScreen({ data, onCheckUpdate }: { data: AppData; onCheckUpdate: () => void }) {
  const [newName, setNewName] = useState('');
  const storage = useStorageStatus();
  const add = async () => {
    const name = newName.trim();
    if (!name) return;
    await addExercise(name);
    setNewName('');
  };
  const exportNow = async () => downloadBackup(await exportBackup());

  return (
    <>
      <Header title="Settings" back="/" />
      <main>
        <section class="card">
          <h3>People</h3>
          {data.people.map((p) => (
            <label key={p.id} class="field inline">
              <span>Name</span>
              <input
                value={p.name}
                onChange={(e) =>
                  e.currentTarget.value.trim() &&
                  db.people.update(p.id, { name: e.currentTarget.value.trim() })
                }
              />
            </label>
          ))}
        </section>

        <section class="card">
          <h3>Exercises</h3>
          <ul class="list compact">
            {data.exercises.map((ex, i) => (
              <li key={ex.id} class="row">
                <a class={`grow${ex.archived ? ' muted' : ''}`} href={`#/exercise/${ex.id}`}>
                  {ex.name}
                  {ex.archived ? ' (hidden)' : ''}
                </a>
                <button
                  type="button"
                  class="icon sm"
                  aria-label={`Move ${ex.name} up`}
                  disabled={i === 0}
                  onClick={() => moveExercise(ex.id, -1)}
                >
                  ↑
                </button>
                <button
                  type="button"
                  class="icon sm"
                  aria-label={`Move ${ex.name} down`}
                  disabled={i === data.exercises.length - 1}
                  onClick={() => moveExercise(ex.id, 1)}
                >
                  ↓
                </button>
              </li>
            ))}
          </ul>
          <div class="field inline">
            <input
              value={newName}
              placeholder="New exercise"
              onInput={(e) => setNewName(e.currentTarget.value)}
              onKeyDown={(e) => e.key === 'Enter' && add()}
            />
            <button type="button" onClick={add} disabled={!newName.trim()}>
              Add
            </button>
          </div>
        </section>

        <section class="card">
          <h3>Progression</h3>
          <div class="field inline">
            <span>Suggest +weight after this many successful sessions in a row</span>
            <Stepper
              value={data.settings.progressAfter}
              step={1}
              min={1}
              label="sessions before increase"
              onChange={(v) => saveSettings({ progressAfter: v })}
            />
          </div>
        </section>

        <section class="card">
          <h3>Backup</h3>
          <p class="small muted">
            Your data lives only on this phone. Export a backup regularly; clearing the browser's site data
            deletes it.
          </p>
          <div class="buttons">
            <button type="button" onClick={exportNow}>
              Export backup
            </button>
            <ImportButton label="Import backup" onDone={() => go('/')} />
          </div>
          <p class="small muted">
            Storage:{' '}
            {storage.persisted === null
              ? 'unknown'
              : storage.persisted
                ? 'protected from cleanup'
                : 'may be cleared'}
            {storage.usage && ` · ${storage.usage}`}
          </p>
          {storage.persisted === false && (
            <button type="button" onClick={storage.request}>
              Protect storage
            </button>
          )}
        </section>

        <section class="card">
          <h3>App</h3>
          <p class="small muted">Build {__BUILD_TIME__}</p>
          <button type="button" onClick={onCheckUpdate}>
            Check for update
          </button>
        </section>
      </main>
    </>
  );
}

export function SetupScreen() {
  const [names, setNames] = useState(['', '']);
  const ready = names.every((n) => n.trim());
  return (
    <>
      <Header title="Welcome to xrcs" />
      <main>
        <p>Who's training? Two people, taking turns on the same machine.</p>
        {names.map((n, i) => (
          <label key={i === 0 ? 'first' : 'second'} class="field">
            <span>{i === 0 ? 'First person' : 'Second person'}</span>
            <input
              value={n}
              placeholder="Nickname"
              onInput={(e) => setNames(names.map((x, j) => (j === i ? e.currentTarget.value : x)))}
            />
          </label>
        ))}
        <button
          type="button"
          class="primary huge"
          disabled={!ready}
          onClick={() => createPeople(names.map((n) => n.trim()))}
        >
          Start
        </button>
        <p class="muted center">or</p>
        <ImportButton label="Import a backup file" />
      </main>
    </>
  );
}
