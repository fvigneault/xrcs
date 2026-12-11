import { useState } from 'preact/hooks';
import { saveProfile } from '../actions';
import type { AppData } from '../data';
import { db, type Exercise, type Outcome, type Person } from '../db';
import { topWeight } from '../logic';
import { fmtDate, Header, LineChart, OutcomeMark, PERSON_COLORS, Stepper } from '../ui';

export function ExerciseScreen({ data, id }: { data: AppData; id: string }) {
  const ex = data.exercise(id);
  if (!ex) {
    return (
      <>
        <Header title="Exercise" back="/" />
        <main>
          <p class="muted">Exercise not found.</p>
        </main>
      </>
    );
  }
  const history = data.done.filter((e) => e.exerciseId === ex.id);
  const series = data.people.map((p, i) => ({
    name: p.name,
    color: PERSON_COLORS[i % PERSON_COLORS.length],
    points: history
      .flatMap((e) =>
        e.results
          .filter((r) => r.personId === p.id && !r.skipped && r.sets.length > 0)
          .map((r) => ({ x: e.doneAt ?? 0, y: topWeight(r.sets) })),
      )
      .reverse(),
  }));
  const update = (patch: Partial<Exercise>) => db.exercises.update(ex.id, patch);

  return (
    <>
      <Header title={ex.name} back="/" />
      <main>
        <section>
          <h2>Weight over time</h2>
          <LineChart series={series} unit="lb" />
        </section>

        {data.people.map((p) => (
          <ProfileCard key={p.id} data={data} exercise={ex} person={p} />
        ))}

        <section>
          <h2>History</h2>
          {history.length === 0 && <p class="muted small">Not done yet.</p>}
          <ul class="list">
            {history.map((e) => (
              <li key={e.id}>
                <a class="row" href={`#/entry/${e.id}`}>
                  <div class="grow">
                    <div class="row-title">{fmtDate(e.doneAt ?? 0)}</div>
                    {e.results.map((r) => (
                      <div key={r.personId} class="small">
                        <b>{data.person(r.personId)?.name}</b>{' '}
                        {r.skipped ? (
                          <span class="muted">skipped</span>
                        ) : (
                          <>
                            {r.sets.map((s) => `${s.weight}×${s.reps}`).join(', ')}{' '}
                            <OutcomeMark outcome={r.outcome} />
                          </>
                        )}
                      </div>
                    ))}
                  </div>
                  <span class="chev">›</span>
                </a>
              </li>
            ))}
          </ul>
        </section>

        <section class="card">
          <h3>Exercise settings</h3>
          <label class="field">
            <span>Name</span>
            <input
              value={ex.name}
              onChange={(e) => e.currentTarget.value.trim() && update({ name: e.currentTarget.value.trim() })}
            />
          </label>
          <div class="field inline">
            <span>Suggested sets</span>
            <Stepper
              value={ex.defaultSets}
              step={1}
              min={1}
              label="sets"
              onChange={(v) => update({ defaultSets: v })}
            />
          </div>
          <div class="field inline">
            <span>Weight step (lb)</span>
            <Stepper
              value={ex.increment}
              step={2.5}
              min={0}
              label="weight step"
              onChange={(v) => update({ increment: v })}
            />
          </div>
          <label class="field inline">
            <span>Hidden (not in weekly list)</span>
            <input
              type="checkbox"
              checked={ex.archived}
              onChange={(e) => update({ archived: e.currentTarget.checked })}
            />
          </label>
        </section>
      </main>
    </>
  );
}

function ProfileCard(props: { data: AppData; exercise: Exercise; person: Person }) {
  const { data, exercise, person } = props;
  const profile = data.profile(exercise.id, person.id);
  const state = data.state(exercise.id, person.id);
  const [setup, setSetup] = useState(profile.setup);
  const [note, setNote] = useState(profile.note);
  const save = (patch: Partial<typeof profile>) => saveProfile({ ...profile, ...patch });

  return (
    <section class="card">
      <div class="card-head">
        <h3>{person.name}</h3>
        <span>
          <b class="num">{state.weight ?? '—'}</b> lb{' '}
          <OutcomeMark outcome={state.outcome} streak={state.streak} />
        </span>
      </div>
      <div class="field inline">
        <span>Target reps</span>
        <Stepper
          value={profile.targetReps}
          step={1}
          min={1}
          label="target reps"
          onChange={(v) => save({ targetReps: v })}
        />
      </div>
      <label class="field">
        <span>Machine setup</span>
        <textarea
          rows={2}
          value={setup}
          placeholder="Seat 4, back pad 2…"
          onInput={(e) => setSetup(e.currentTarget.value)}
          onBlur={() => save({ setup: setup.trim() })}
        />
      </label>
      <label class="field">
        <span>Note</span>
        <textarea
          rows={2}
          value={note}
          onInput={(e) => setNote(e.currentTarget.value)}
          onBlur={() => save({ note: note.trim() })}
        />
      </label>
      <details>
        <summary class="small muted">Starting point (before the first logged session)</summary>
        <div class="field inline">
          <span>Weight (lb)</span>
          <Stepper
            value={profile.baseWeight ?? 0}
            step={exercise.increment || 5}
            label="starting weight"
            onChange={(v) => save({ baseWeight: v })}
          />
        </div>
        <label class="field inline">
          <span>Result</span>
          <select
            value={profile.baseOutcome ?? ''}
            onChange={(e) => {
              const v = e.currentTarget.value;
              save({ baseOutcome: v === '' ? null : (v as Outcome), baseStreak: v === 'success' ? 1 : 0 });
            }}
          >
            <option value="">unknown</option>
            <option value="success">success</option>
            <option value="failed">failed</option>
          </select>
        </label>
      </details>
    </section>
  );
}
