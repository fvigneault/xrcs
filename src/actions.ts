import {
  DEFAULT_INCREMENT,
  DEFAULT_SETS,
  DEFAULT_SETTINGS,
  db,
  defaultProfile,
  type Entry,
  type Exercise,
  newId,
  type Person,
  type PersonResult,
  type Profile,
  profileId,
  type Session,
  type Settings,
} from './db';
import { personState, planResult, resultsFor, suggestWeight } from './logic';

export async function getSettings(): Promise<Settings> {
  return (await db.meta.get('settings')) ?? DEFAULT_SETTINGS;
}

export async function saveSettings(patch: Partial<Omit<Settings, 'key'>>): Promise<void> {
  await db.meta.put({ ...(await getSettings()), ...patch });
}

export async function sortedPeople(): Promise<Person[]> {
  return db.people.orderBy('order').toArray();
}

export async function activeExercises(): Promise<Exercise[]> {
  return (await db.exercises.orderBy('order').toArray()).filter((e) => !e.archived);
}

export async function getProfile(exerciseId: string, personId: string): Promise<Profile> {
  return (await db.profiles.get(profileId(exerciseId, personId))) ?? defaultProfile(exerciseId, personId);
}

export async function saveProfile(p: Profile): Promise<void> {
  await db.profiles.put(p);
}

export async function createPeople(names: string[]): Promise<void> {
  await db.people.bulkAdd(names.map((name, order) => ({ id: newId(), name, order })));
}

export async function addExercise(name: string): Promise<string> {
  const last = await db.exercises.orderBy('order').last();
  const id = newId();
  await db.exercises.add({
    id,
    name,
    order: (last?.order ?? -1) + 1,
    defaultSets: DEFAULT_SETS,
    increment: DEFAULT_INCREMENT,
    archived: false,
  });
  return id;
}

export async function moveExercise(id: string, delta: -1 | 1): Promise<void> {
  await db.transaction('rw', db.exercises, async () => {
    const list = await db.exercises.orderBy('order').toArray();
    const i = list.findIndex((e) => e.id === id);
    const j = i + delta;
    if (i < 0 || j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j], list[i]];
    await db.exercises.bulkPut(list.map((e, order) => ({ ...e, order })));
  });
}

export async function activeSession(): Promise<Session | undefined> {
  return db.sessions.filter((s) => s.endedAt === undefined).first();
}

export async function startSession(): Promise<string> {
  const existing = await activeSession();
  if (existing) return existing.id;
  const id = newId();
  await db.sessions.add({ id, startedAt: Date.now(), bodyWeights: {} });
  return id;
}

/** Where each person stands on an exercise and what to suggest next. */
export async function exerciseOutlook(exercise: Exercise, people: Person[]) {
  const [entries, settings] = await Promise.all([
    db.entries.where('exerciseId').equals(exercise.id).toArray(),
    getSettings(),
  ]);
  return Promise.all(
    people.map(async (person) => {
      const profile = await getProfile(exercise.id, person.id);
      const state = personState(profile, resultsFor(entries, person.id));
      return {
        person,
        profile,
        state,
        suggested: suggestWeight(state, exercise.increment, settings.progressAfter),
      };
    }),
  );
}

export async function startEntry(sessionId: string, exerciseId: string): Promise<string> {
  const draft = await db.entries
    .where('sessionId')
    .equals(sessionId)
    .filter((e) => e.exerciseId === exerciseId && e.doneAt === undefined)
    .first();
  if (draft) return draft.id;

  const exercise = await db.exercises.get(exerciseId);
  if (!exercise) throw new Error('Unknown exercise');
  const outlook = await exerciseOutlook(exercise, await sortedPeople());
  const entry: Entry = {
    id: newId(),
    sessionId,
    exerciseId,
    startedAt: Date.now(),
    results: outlook.map((o) =>
      planResult({
        personId: o.person.id,
        state: o.state,
        suggested: o.suggested,
        targetReps: o.profile.targetReps,
        sets: exercise.defaultSets,
      }),
    ),
  };
  await db.entries.add(entry);
  return entry.id;
}

export async function updateResults(
  entryId: string,
  change: (r: PersonResult) => PersonResult,
  personId?: string,
): Promise<void> {
  await db.transaction('rw', db.entries, async () => {
    const entry = await db.entries.get(entryId);
    if (!entry) return;
    const results = entry.results.map((r) =>
      personId === undefined || r.personId === personId ? change(r) : r,
    );
    await db.entries.put({ ...entry, results });
  });
}

/** Marks the exercise done and remembers changed rep targets for next time. */
export async function finishEntry(entryId: string): Promise<void> {
  await db.transaction('rw', db.entries, db.profiles, async () => {
    const entry = await db.entries.get(entryId);
    if (!entry) return;
    if (entry.doneAt === undefined) await db.entries.put({ ...entry, doneAt: Date.now() });
    for (const r of entry.results) {
      if (r.skipped) continue;
      const profile = await getProfile(entry.exerciseId, r.personId);
      if (profile.targetReps !== r.targetReps)
        await db.profiles.put({ ...profile, targetReps: r.targetReps });
    }
  });
}

export async function deleteEntry(entryId: string): Promise<void> {
  await db.entries.delete(entryId);
}

export async function finishSession(sessionId: string, bodyWeights: Record<string, number>): Promise<void> {
  await db.transaction('rw', db.sessions, db.entries, async () => {
    const session = await db.sessions.get(sessionId);
    if (!session) return;
    // Exercises opened but never marked done are dropped.
    const drafts = await db.entries
      .where('sessionId')
      .equals(sessionId)
      .filter((e) => e.doneAt === undefined)
      .primaryKeys();
    await db.entries.bulkDelete(drafts);
    await db.sessions.put({ ...session, endedAt: session.endedAt ?? Date.now(), bodyWeights });
  });
}

export async function deleteSession(sessionId: string): Promise<void> {
  await db.transaction('rw', db.sessions, db.entries, async () => {
    await db.entries.where('sessionId').equals(sessionId).delete();
    await db.sessions.delete(sessionId);
  });
}

export async function lastBodyWeights(): Promise<Record<string, number>> {
  const sessions = await db.sessions.orderBy('startedAt').reverse().toArray();
  const out: Record<string, number> = {};
  for (const s of sessions) {
    for (const [pid, w] of Object.entries(s.bodyWeights)) if (!(pid in out)) out[pid] = w;
  }
  return out;
}
