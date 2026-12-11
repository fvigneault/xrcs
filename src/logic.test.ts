import { describe, expect, it } from 'vitest';
import { defaultProfile, type PersonResult } from './db';
import {
  deriveOutcome,
  editSet,
  personState,
  planResult,
  setCount,
  setPlannedWeight,
  suggestWeight,
  weekStart,
} from './logic';

const base = (weight: number | null, outcome: 'success' | 'failed' | null, streak: number) => ({
  ...defaultProfile('e', 'p'),
  baseWeight: weight,
  baseOutcome: outcome,
  baseStreak: streak,
});

const done = (planned: number, sets: [number, number][], target = 10): PersonResult => {
  const r: PersonResult = {
    personId: 'p',
    plannedWeight: planned,
    previousWeight: null,
    suggestedWeight: null,
    targetReps: target,
    sets: sets.map(([weight, reps]) => ({ weight, reps })),
    outcome: 'success',
    outcomeOverridden: false,
    skipped: false,
  };
  return { ...r, outcome: deriveOutcome(r) };
};

describe('personState', () => {
  it('starts from the baseline', () => {
    expect(personState(base(70, 'success', 2), [])).toEqual({ weight: 70, outcome: 'success', streak: 2 });
  });

  it('counts consecutive successes at the same weight', () => {
    const s = personState(base(70, 'success', 1), [
      done(70, [
        [70, 10],
        [70, 10],
        [70, 10],
      ]),
    ]);
    expect(s).toEqual({ weight: 70, outcome: 'success', streak: 2 });
  });

  it('resets the streak on a new weight', () => {
    const s = personState(base(70, 'success', 3), [
      done(75, [
        [75, 10],
        [75, 10],
      ]),
    ]);
    expect(s).toEqual({ weight: 75, outcome: 'success', streak: 1 });
  });

  it('keeps the planned weight after a failure', () => {
    const s = personState(base(70, 'success', 1), [
      done(75, [
        [75, 10],
        [70, 8],
      ]),
    ]);
    expect(s).toEqual({ weight: 75, outcome: 'failed', streak: 0 });
  });

  it('ignores skipped results', () => {
    const r = { ...done(90, [[90, 10]]), skipped: true };
    expect(personState(base(70, 'failed', 0), [r]).weight).toBe(70);
  });
});

describe('suggestWeight', () => {
  it('suggests an increase once the streak reaches the threshold', () => {
    expect(suggestWeight({ weight: 70, outcome: 'success', streak: 1 }, 5, 1)).toBe(75);
    expect(suggestWeight({ weight: 70, outcome: 'success', streak: 1 }, 5, 2)).toBe(70);
  });

  it('keeps the weight after a failure', () => {
    expect(suggestWeight({ weight: 30, outcome: 'failed', streak: 0 }, 5, 1)).toBe(30);
  });

  it('has nothing to suggest without a weight', () => {
    expect(suggestWeight({ weight: null, outcome: null, streak: 0 }, 5, 1)).toBeNull();
  });
});

describe('editing a result', () => {
  const plan = () =>
    planResult({
      personId: 'p',
      state: { weight: 70, outcome: 'success', streak: 1 },
      suggested: 75,
      targetReps: 10,
      sets: 3,
    });

  it('plans every set at the suggested weight and is a success by default', () => {
    const r = plan();
    expect(r.sets).toEqual([
      { weight: 75, reps: 10 },
      { weight: 75, reps: 10 },
      { weight: 75, reps: 10 },
    ]);
    expect(r.suggestedWeight).toBe(75);
    expect(r.outcome).toBe('success');
  });

  it('keeping the current weight moves every set', () => {
    const r = setPlannedWeight(plan(), 70);
    expect(r.sets.map((s) => s.weight)).toEqual([70, 70, 70]);
    expect(r.outcome).toBe('success');
  });

  it('a weight drop mid-way carries over to later sets and fails', () => {
    const r = editSet(plan(), 1, { weight: 70, reps: 10 });
    expect(r.sets.map((s) => s.weight)).toEqual([75, 70, 70]);
    expect(r.outcome).toBe('failed');
  });

  it('missing reps fails only that set', () => {
    const r = editSet(plan(), 2, { weight: 75, reps: 8 });
    expect(r.sets.map((s) => s.reps)).toEqual([10, 10, 8]);
    expect(r.outcome).toBe('failed');
  });

  it('respects a manual outcome', () => {
    const r = editSet({ ...plan(), outcome: 'success', outcomeOverridden: true }, 2, { weight: 75, reps: 8 });
    expect(r.outcome).toBe('success');
  });

  it('adds a fourth set copying the last one', () => {
    const r = setCount(editSet(plan(), 2, { weight: 70, reps: 10 }), 4);
    expect(r.sets.at(-1)).toEqual({ weight: 70, reps: 10 });
  });
});

describe('weekStart', () => {
  it('starts on Saturday', () => {
    // Thursday 2026-12-10 → Saturday 2026-12-05
    expect(weekStart(new Date(2026, 11, 10, 18)).toDateString()).toBe(new Date(2026, 11, 5).toDateString());
    // Saturday itself
    expect(weekStart(new Date(2026, 11, 12, 9)).toDateString()).toBe(new Date(2026, 11, 12).toDateString());
    // Friday is the last day
    expect(weekStart(new Date(2026, 11, 11, 23)).toDateString()).toBe(new Date(2026, 11, 5).toDateString());
  });
});
