import { startEntry } from '../actions';
import type { AppData } from '../data';
import type { Entry, Exercise } from '../db';
import { go } from '../hooks';
import { fmtTime, fmtWeight, Header, OutcomeMark } from '../ui';

export function SessionScreen({ data }: { data: AppData }) {
  const session = data.activeSession;
  if (!session) {
    return (
      <>
        <Header title="Session" back="/" />
        <main>
          <p class="muted">No session in progress.</p>
        </main>
      </>
    );
  }

  const entries = data.sessionEntries(session.id);
  const drafts = entries.filter((e) => e.doneAt === undefined);
  const finished = entries.filter((e) => e.doneAt !== undefined);
  const doneWeek = data.doneThisWeek();
  const remaining = data.activeExercises.filter((e) => !doneWeek.has(e.id));
  const earlier = data.activeExercises.filter(
    (e) => doneWeek.has(e.id) && !finished.some((f) => f.exerciseId === e.id),
  );

  const open = async (exerciseId: string) => {
    const id = await startEntry(session.id, exerciseId);
    go(`/entry/${id}`);
  };

  return (
    <>
      <Header
        title={`Session · ${fmtTime(session.startedAt)}`}
        back="/"
        right={
          <button type="button" class="link strong" onClick={() => go('/finish')}>
            Finish
          </button>
        }
      />
      <main>
        {drafts.length > 0 && (
          <section>
            <h2>In progress</h2>
            <ul class="list">
              {drafts.map((e) => (
                <EntryRow key={e.id} data={data} entry={e} />
              ))}
            </ul>
          </section>
        )}

        <section>
          <h2>
            Left this week <span class="muted">({remaining.length})</span>
          </h2>
          {remaining.length === 0 && <p class="muted small">Everything is done this week. 🎉</p>}
          <ul class="list">
            {remaining.map((ex) => (
              <ExerciseRow key={ex.id} data={data} exercise={ex} onPick={() => open(ex.id)} />
            ))}
          </ul>
        </section>

        {finished.length > 0 && (
          <section>
            <h2>Done this session</h2>
            <ul class="list">
              {finished.map((e) => (
                <EntryRow key={e.id} data={data} entry={e} />
              ))}
            </ul>
          </section>
        )}

        {earlier.length > 0 && (
          <section>
            <h2>Done earlier this week</h2>
            <ul class="list dim">
              {earlier.map((ex) => (
                <ExerciseRow key={ex.id} data={data} exercise={ex} onPick={() => open(ex.id)} />
              ))}
            </ul>
          </section>
        )}
      </main>
    </>
  );
}

function ExerciseRow(props: { data: AppData; exercise: Exercise; onPick: () => void }) {
  const { data, exercise } = props;
  return (
    <li>
      <button type="button" class="row pick" onClick={props.onPick}>
        <div class="grow row-title">{exercise.name}</div>
        {data.people.map((p) => {
          const state = data.state(exercise.id, p.id);
          const next = data.suggestion(exercise.id, p.id);
          const up = next !== null && state.weight !== null && next > state.weight;
          return (
            <div key={p.id} class="pw">
              <span class="who">{p.name}</span>
              <span class="num">{fmtWeight(next)}</span>
              {up ? <span class="mark up">↑</span> : <OutcomeMark outcome={state.outcome} />}
            </div>
          );
        })}
      </button>
    </li>
  );
}

function EntryRow(props: { data: AppData; entry: Entry }) {
  const { data, entry } = props;
  const ex = data.exercise(entry.exerciseId);
  return (
    <li>
      <a class="row" href={`#/entry/${entry.id}`}>
        <div class="grow row-title">{ex?.name ?? 'Deleted exercise'}</div>
        {entry.results.map((r) => (
          <div key={r.personId} class="pw">
            <span class="who">{data.person(r.personId)?.name}</span>
            {r.skipped ? (
              <span class="muted small">skip</span>
            ) : (
              <>
                <span class="num">{Math.max(...r.sets.map((s) => s.weight))}</span>
                {entry.doneAt !== undefined ? (
                  <OutcomeMark outcome={r.outcome} />
                ) : (
                  <span class="mark none">…</span>
                )}
              </>
            )}
          </div>
        ))}
      </a>
    </li>
  );
}
