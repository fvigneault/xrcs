import type { Entry, Outcome, PersonResult, Profile, SetResult } from './db';

export interface PersonState {
  /** Working weight to start from, or null if never set. */
  weight: number | null;
  outcome: Outcome | null;
  /** Consecutive successes at `weight`. */
  streak: number;
}

/** Replays a person's finished, non-skipped results (oldest first) on top of their baseline. */
export function personState(profile: Profile | undefined, results: PersonResult[]): PersonState {
  let state: PersonState = {
    weight: profile?.baseWeight ?? null,
    outcome: profile?.baseOutcome ?? null,
    streak: profile?.baseStreak ?? 0,
  };
  for (const r of results) {
    if (r.skipped || r.sets.length === 0) continue;
    if (r.outcome === 'success') {
      const weight = topWeight(r.sets);
      const sameWeight = state.outcome === 'success' && state.weight === weight;
      state = { weight, outcome: 'success', streak: sameWeight ? state.streak + 1 : 1 };
    } else {
      state = { weight: r.plannedWeight, outcome: 'failed', streak: 0 };
    }
  }
  return state;
}

export function suggestWeight(state: PersonState, increment: number, progressAfter: number): number | null {
  if (state.weight === null) return null;
  if (state.outcome === 'success' && state.streak >= progressAfter) return state.weight + increment;
  return state.weight;
}

export function topWeight(sets: SetResult[]): number {
  return sets.reduce((max, s) => Math.max(max, s.weight), 0);
}

/** Success when every set reached the target reps at the planned weight or more. */
export function deriveOutcome(r: Pick<PersonResult, 'sets' | 'plannedWeight' | 'targetReps'>): Outcome {
  const ok = r.sets.length > 0 && r.sets.every((s) => s.weight >= r.plannedWeight && s.reps >= r.targetReps);
  return ok ? 'success' : 'failed';
}

/** Re-derives the outcome after an edit, unless the user set it by hand. */
export function withOutcome(r: PersonResult): PersonResult {
  return r.outcomeOverridden ? r : { ...r, outcome: deriveOutcome(r) };
}

/** Finished results for one person on one exercise, oldest first. */
export function resultsFor(entries: Entry[], personId: string): PersonResult[] {
  return entries
    .filter((e) => e.doneAt !== undefined)
    .sort((a, b) => (a.doneAt ?? 0) - (b.doneAt ?? 0))
    .flatMap((e) => e.results.filter((r) => r.personId === personId));
}

export function planResult(args: {
  personId: string;
  state: PersonState;
  suggested: number | null;
  targetReps: number;
  sets: number;
}): PersonResult {
  const planned = args.suggested ?? args.state.weight ?? 0;
  return {
    personId: args.personId,
    plannedWeight: planned,
    previousWeight: args.state.weight,
    suggestedWeight: args.suggested !== null && args.suggested !== args.state.weight ? args.suggested : null,
    targetReps: args.targetReps,
    sets: Array.from({ length: args.sets }, () => ({ weight: planned, reps: args.targetReps })),
    outcome: 'success',
    outcomeOverridden: false,
    skipped: false,
  };
}

/** Changes the planned weight; sets still at the old planned weight follow it. */
export function setPlannedWeight(r: PersonResult, weight: number): PersonResult {
  const w = Math.max(0, weight);
  const sets = r.sets.map((s) => (s.weight === r.plannedWeight ? { ...s, weight: w } : s));
  return withOutcome({ ...r, plannedWeight: w, sets });
}

/** Changes the target reps; sets still at the old target follow it. */
export function setTargetReps(r: PersonResult, reps: number): PersonResult {
  const t = Math.max(1, reps);
  const sets = r.sets.map((s) => (s.reps === r.targetReps ? { ...s, reps: t } : s));
  return withOutcome({ ...r, targetReps: t, sets });
}

/** Edits one set. A weight change carries over to the sets after it. */
export function editSet(r: PersonResult, index: number, next: SetResult): PersonResult {
  const prev = r.sets[index];
  if (!prev) return r;
  const weightChanged = next.weight !== prev.weight;
  const sets = r.sets.map((s, i) => {
    if (i === index) return { weight: Math.max(0, next.weight), reps: Math.max(0, next.reps) };
    if (i > index && weightChanged) return { ...s, weight: Math.max(0, next.weight) };
    return s;
  });
  return withOutcome({ ...r, sets });
}

export function setCount(r: PersonResult, count: number): PersonResult {
  const n = Math.max(1, count);
  const last = r.sets.at(-1) ?? { weight: r.plannedWeight, reps: r.targetReps };
  const sets =
    r.sets.length >= n
      ? r.sets.slice(0, n)
      : [...r.sets, ...Array.from({ length: n - r.sets.length }, () => ({ ...last }))];
  return withOutcome({ ...r, sets });
}

/** Start of the training week: Saturday 00:00 local time. */
export function weekStart(now: Date): Date {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const daysSinceSaturday = (d.getDay() + 1) % 7;
  d.setDate(d.getDate() - daysSinceSaturday);
  return d;
}

export function addDays(d: Date, days: number): Date {
  const r = new Date(d);
  r.setDate(r.getDate() + days);
  return r;
}
