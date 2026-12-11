import { startSession } from '../actions';
import type { AppData } from '../data';
import { go } from '../hooks';
import { addDays, weekStart } from '../logic';
import { fmtDate, fmtTime, fmtWeight, Header, LineChart, OutcomeMark, PERSON_COLORS } from '../ui';

export function Home({ data }: { data: AppData }) {
  const active = data.activeSession;
  const now = new Date();
  const start = weekStart(now);
  const doneWeek = data.doneThisWeek(now);
  const exercises = data.activeExercises;
  const doneCount = exercises.filter((e) => doneWeek.has(e.id)).length;

  const begin = async () => {
    await startSession();
    go('/session');
  };

  const bodySeries = data.people.map((p, i) => ({
    name: p.name,
    color: PERSON_COLORS[i % PERSON_COLORS.length],
    points: data.sessions
      .filter((s) => s.bodyWeights[p.id] !== undefined)
      .map((s) => ({ x: s.startedAt, y: s.bodyWeights[p.id] }))
      .reverse(),
  }));
  const hasBody = bodySeries.some((s) => s.points.length > 0);

  return (
    <>
      <Header
        title="xrcs"
        right={
          <button type="button" class="icon" aria-label="Settings" onClick={() => go('/settings')}>
            ⚙
          </button>
        }
      />
      <main>
        {active ? (
          <button type="button" class="primary huge" onClick={() => go('/session')}>
            Resume session
            <small>started {fmtTime(active.startedAt)}</small>
          </button>
        ) : (
          <button type="button" class="primary huge" onClick={begin} disabled={exercises.length === 0}>
            Start session
          </button>
        )}
        {exercises.length === 0 && (
          <p class="muted">
            No exercises yet. Add them in <a href="#/settings">Settings</a>, or import a backup.
          </p>
        )}

        <section>
          <h2>
            This week{' '}
            <span class="muted">
              {fmtDate(start.getTime(), { month: 'short', day: 'numeric' })} –{' '}
              {fmtDate(addDays(start, 6).getTime(), { month: 'short', day: 'numeric' })}
            </span>
          </h2>
          <progress max={Math.max(1, exercises.length)} value={doneCount} />
          <p class="small muted">
            {doneCount} of {exercises.length} exercises done
          </p>
        </section>

        <section>
          <h2>Progress</h2>
          <ul class="list">
            {exercises.map((ex) => {
              const last = data.lastDone(ex.id);
              return (
                <li key={ex.id}>
                  <a class="row" href={`#/exercise/${ex.id}`}>
                    <div class="grow">
                      <div class="row-title">
                        {doneWeek.has(ex.id) && <span class="check">✓ </span>}
                        {ex.name}
                      </div>
                      <div class="small muted">
                        {last ? `last ${fmtDate(last.doneAt ?? 0)}` : 'not done yet'}
                      </div>
                    </div>
                    {data.people.map((p) => {
                      const s = data.state(ex.id, p.id);
                      return (
                        <div key={p.id} class="pw">
                          <span class="who">{p.name}</span>
                          <span class="num">{fmtWeight(s.weight)}</span>
                          <OutcomeMark outcome={s.outcome} streak={s.streak} />
                        </div>
                      );
                    })}
                  </a>
                </li>
              );
            })}
          </ul>
        </section>

        {hasBody && (
          <section>
            <h2>Body weight</h2>
            <LineChart series={bodySeries} unit="lb" />
          </section>
        )}

        <section>
          <h2>Sessions</h2>
          {data.sessions.length === 0 && <p class="muted small">No sessions yet.</p>}
          <ul class="list">
            {data.sessions.slice(0, 30).map((s) => {
              const n = data.sessionEntries(s.id).filter((e) => e.doneAt !== undefined).length;
              const mins = s.endedAt ? Math.round((s.endedAt - s.startedAt) / 60000) : null;
              return (
                <li key={s.id}>
                  <a class="row" href={s.endedAt ? `#/sessions/${s.id}` : '#/session'}>
                    <div class="grow">
                      <div class="row-title">{fmtDate(s.startedAt)}</div>
                      <div class="small muted">
                        {n} exercise{n === 1 ? '' : 's'}
                        {mins !== null ? ` · ${mins} min` : ' · in progress'}
                      </div>
                    </div>
                    <span class="chev">›</span>
                  </a>
                </li>
              );
            })}
          </ul>
        </section>
      </main>
    </>
  );
}
