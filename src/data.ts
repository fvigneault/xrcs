import {
  DEFAULT_SETTINGS,
  db,
  defaultProfile,
  type Entry,
  type Exercise,
  type Person,
  type Profile,
  profileId,
  type Session,
  type Settings,
} from './db';
import { useLive } from './hooks';
import { type PersonState, personState, resultsFor, suggestWeight, weekStart } from './logic';

/** Everything the app shows. The dataset stays small (a few hundred rows a year), so screens load it whole. */
export function useAll() {
  return useLive(async () => {
    const [people, exercises, profiles, sessions, entries, settings] = await Promise.all([
      db.people.orderBy('order').toArray(),
      db.exercises.orderBy('order').toArray(),
      db.profiles.toArray(),
      db.sessions.orderBy('startedAt').reverse().toArray(),
      db.entries.toArray(),
      db.meta.get('settings'),
    ]);
    return new AppData(people, exercises, profiles, sessions, entries, settings ?? DEFAULT_SETTINGS);
  }, []);
}

export class AppData {
  private readonly profileMap: Map<string, Profile>;
  readonly done: Entry[];

  constructor(
    readonly people: Person[],
    readonly exercises: Exercise[],
    profiles: Profile[],
    readonly sessions: Session[],
    readonly entries: Entry[],
    readonly settings: Settings,
  ) {
    this.profileMap = new Map(profiles.map((p) => [p.id, p]));
    this.done = entries
      .filter((e) => e.doneAt !== undefined)
      .sort((a, b) => (b.doneAt ?? 0) - (a.doneAt ?? 0));
  }

  get activeExercises() {
    return this.exercises.filter((e) => !e.archived);
  }

  get activeSession() {
    return this.sessions.find((s) => s.endedAt === undefined);
  }

  exercise(id: string) {
    return this.exercises.find((e) => e.id === id);
  }

  person(id: string) {
    return this.people.find((p) => p.id === id);
  }

  profile(exerciseId: string, personId: string): Profile {
    return this.profileMap.get(profileId(exerciseId, personId)) ?? defaultProfile(exerciseId, personId);
  }

  state(exerciseId: string, personId: string): PersonState {
    const entries = this.entries.filter((e) => e.exerciseId === exerciseId);
    return personState(this.profile(exerciseId, personId), resultsFor(entries, personId));
  }

  suggestion(exerciseId: string, personId: string): number | null {
    const ex = this.exercise(exerciseId);
    return suggestWeight(this.state(exerciseId, personId), ex?.increment ?? 0, this.settings.progressAfter);
  }

  lastDone(exerciseId: string): Entry | undefined {
    return this.done.find((e) => e.exerciseId === exerciseId);
  }

  /** Exercise ids finished since Saturday. */
  doneThisWeek(now = new Date()): Set<string> {
    const start = weekStart(now).getTime();
    return new Set(this.done.filter((e) => (e.doneAt ?? 0) >= start).map((e) => e.exerciseId));
  }

  sessionEntries(sessionId: string): Entry[] {
    return this.entries.filter((e) => e.sessionId === sessionId).sort((a, b) => a.startedAt - b.startedAt);
  }
}
