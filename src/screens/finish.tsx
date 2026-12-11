import { useState } from 'preact/hooks';
import { deleteSession, finishSession } from '../actions';
import type { AppData } from '../data';
import type { Session } from '../db';
import { go, vibrate } from '../hooks';
import { fmtDate, fmtTime, fmtWeight, Header, OutcomeMark } from '../ui';

/** Body weights for a session, optional. Used both when finishing and when editing a past session. */
function BodyWeights(props: {
  data: AppData;
  session: Session;
  onSave: (weights: Record<string, number>) => Promise<void>;
  saveLabel: string;
}) {
  const { data, session } = props;
  const last = (pid: string) =>
    data.sessions.find((s) => s.id !== session.id && s.bodyWeights[pid] !== undefined);
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(data.people.map((p) => [p.id, session.bodyWeights[p.id]?.toString() ?? ''])),
  );
  const save = async () => {
    const out: Record<string, number> = {};
    for (const [pid, raw] of Object.entries(values)) {
      const v = Number.parseFloat(raw.replace(',', '.'));
      if (Number.isFinite(v) && v > 0) out[pid] = v;
    }
    await props.onSave(out);
  };
  return (
    <section>
      <h2>
        Body weight <span class="muted">(optional, lb)</span>
      </h2>
      {data.people.map((p) => {
        const prev = last(p.id);
        return (
          <label key={p.id} class="field inline">
            <span>{p.name}</span>
            <input
              inputMode="decimal"
              value={values[p.id]}
              placeholder={prev ? `last ${prev.bodyWeights[p.id]}` : '—'}
              onInput={(e) => setValues({ ...values, [p.id]: e.currentTarget.value })}
            />
          </label>
        );
      })}
      <button type="button" class="primary huge" onClick={save}>
        {props.saveLabel}
      </button>
    </section>
  );
}

export function FinishScreen({ data }: { data: AppData }) {
  const session = data.activeSession;
  if (!session) {
    return (
      <>
        <Header title="Finish session" back="/" />
        <main>
          <p class="muted">No session in progress.</p>
        </main>
      </>
    );
  }
  const entries = data.sessionEntries(session.id);
  const done = entries.filter((e) => e.doneAt !== undefined);
  const drafts = entries.length - done.length;

  const discard = async () => {
    if (!confirm('Discard this session? Nothing from it will be kept.')) return;
    await deleteSession(session.id);
    go('/');
  };

  return (
    <>
      <Header title="Finish session" back="/session" />
      <main>
        <p>
          {done.length} exercise{done.length === 1 ? '' : 's'} done since {fmtTime(session.startedAt)}.
          {drafts > 0 && <span class="warn"> {drafts} not marked done will be dropped.</span>}
        </p>
        <BodyWeights
          data={data}
          session={session}
          saveLabel="Finish session"
          onSave={async (w) => {
            await finishSession(session.id, w);
            vibrate(60);
            go('/');
          }}
        />
        <button type="button" class="link danger center" onClick={discard}>
          Discard session
        </button>
      </main>
    </>
  );
}

export function SessionDetail({ data, id }: { data: AppData; id: string }) {
  const session = data.sessions.find((s) => s.id === id);
  if (!session) {
    return (
      <>
        <Header title="Session" back="/" />
        <main>
          <p class="muted">Session not found.</p>
        </main>
      </>
    );
  }
  const entries = data.sessionEntries(session.id);
  const remove = async () => {
    if (!confirm('Delete this session and everything logged in it?')) return;
    await deleteSession(session.id);
    go('/');
  };
  return (
    <>
      <Header title={fmtDate(session.startedAt)} back="/" />
      <main>
        <p class="muted small">
          {fmtTime(session.startedAt)}
          {session.endedAt ? ` – ${fmtTime(session.endedAt)}` : ''}
        </p>
        <ul class="list">
          {entries.map((e) => (
            <li key={e.id}>
              <a class="row" href={`#/entry/${e.id}`}>
                <div class="grow row-title">{data.exercise(e.exerciseId)?.name ?? 'Deleted exercise'}</div>
                {e.results.map((r) => (
                  <div key={r.personId} class="pw">
                    <span class="who">{data.person(r.personId)?.name}</span>
                    {r.skipped ? (
                      <span class="muted small">skip</span>
                    ) : (
                      <>
                        <span class="num">{fmtWeight(Math.max(...r.sets.map((s) => s.weight)))}</span>
                        <OutcomeMark outcome={r.outcome} />
                      </>
                    )}
                  </div>
                ))}
              </a>
            </li>
          ))}
        </ul>
        <BodyWeights
          data={data}
          session={session}
          saveLabel="Save body weight"
          onSave={async (w) => {
            await finishSession(session.id, w);
            vibrate(30);
          }}
        />
        <button type="button" class="link danger center" onClick={remove}>
          Delete session
        </button>
      </main>
    </>
  );
}
