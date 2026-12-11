import Dexie, { type EntityTable } from 'dexie';

export type Outcome = 'success' | 'failed';

export interface Person {
  id: string;
  name: string;
  order: number;
}

export interface Exercise {
  id: string;
  name: string;
  order: number;
  /** Suggested number of sets when starting this exercise. */
  defaultSets: number;
  /** Weight added when suggesting progressive overload, in lb. */
  increment: number;
  archived: boolean;
}

/** Per person, per exercise: targets, machine setup, and the starting point before any logged history. */
export interface Profile {
  /** `${exerciseId}:${personId}` */
  id: string;
  exerciseId: string;
  personId: string;
  targetReps: number;
  /** Machine adjustments (seat height, pad position…). */
  setup: string;
  note: string;
  baseWeight: number | null;
  baseOutcome: Outcome | null;
  /** Consecutive successes at baseWeight before the first logged entry. */
  baseStreak: number;
}

export interface SetResult {
  weight: number;
  reps: number;
}

export interface PersonResult {
  personId: string;
  /** Weight planned when the exercise started (suggestion, or kept weight). */
  plannedWeight: number;
  /** Weight the person was at before this entry, used to offer "keep". */
  previousWeight: number | null;
  /** Suggested weight at start, if it differs from previousWeight. */
  suggestedWeight: number | null;
  targetReps: number;
  sets: SetResult[];
  outcome: Outcome;
  outcomeOverridden: boolean;
  skipped: boolean;
}

export interface Entry {
  id: string;
  sessionId: string;
  exerciseId: string;
  startedAt: number;
  /** Unset while the exercise is in progress. */
  doneAt?: number;
  results: PersonResult[];
}

export interface Session {
  id: string;
  startedAt: number;
  /** Unset while the session is in progress. */
  endedAt?: number;
  /** Body weight in lb, by person id. */
  bodyWeights: Record<string, number>;
}

export interface Settings {
  key: 'settings';
  /** Suggest an increase after this many successful sessions in a row at the same weight. */
  progressAfter: number;
}

export const DEFAULT_SETTINGS: Settings = { key: 'settings', progressAfter: 1 };
export const DEFAULT_TARGET_REPS = 10;
export const DEFAULT_SETS = 3;
export const DEFAULT_INCREMENT = 5;

export type Meta = Settings;

export class XrcsDb extends Dexie {
  people!: EntityTable<Person, 'id'>;
  exercises!: EntityTable<Exercise, 'id'>;
  profiles!: EntityTable<Profile, 'id'>;
  sessions!: EntityTable<Session, 'id'>;
  entries!: EntityTable<Entry, 'id'>;
  meta!: EntityTable<Meta, 'key'>;

  constructor(name = 'xrcs-data') {
    super(name);
    this.version(1).stores({
      people: 'id, order',
      exercises: 'id, order',
      profiles: 'id, exerciseId, personId',
      sessions: 'id, startedAt, endedAt',
      entries: 'id, sessionId, exerciseId, doneAt',
      meta: 'key',
    });
  }
}

export const db = new XrcsDb();

export const TABLES = ['people', 'exercises', 'profiles', 'sessions', 'entries', 'meta'] as const;
export type TableName = (typeof TABLES)[number];

export const newId = (): string => crypto.randomUUID();
export const profileId = (exerciseId: string, personId: string): string => `${exerciseId}:${personId}`;

export function defaultProfile(exerciseId: string, personId: string): Profile {
  return {
    id: profileId(exerciseId, personId),
    exerciseId,
    personId,
    targetReps: DEFAULT_TARGET_REPS,
    setup: '',
    note: '',
    baseWeight: null,
    baseOutcome: null,
    baseStreak: 0,
  };
}
