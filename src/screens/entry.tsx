import { useState } from 'preact/hooks';
import { deleteEntry, finishEntry, saveProfile, updateResults } from '../actions';
import type { AppData } from '../data';
import type { Entry, Exercise, Person, PersonResult } from '../db';
import { go, vibrate } from '../hooks';
import { deriveOutcome, editSet, setCount, setPlannedWeight, setTargetReps, withOutcome } from '../logic';
import { Header, Sheet, Stepper } from '../ui';

export function EntryScreen({ data, id }: { data: AppData; id: string }) {
  const entry = data.entries.find((e) => e.id === id);
  const [editing, setEditing] = useState<{ personId: string; index: number } | null>(null);
  const [notesFor, setNotesFor] = useState<string | null>(null);

  if (!entry) {
    return (
      <>
        <Header title="Exercise" back="/" />
        <main>
          <p class="muted">This exercise is no longer in the log.</p>
        </main>
      </>
    );
  }
  const exercise = data.exercise(entry.exerciseId);
  const session = data.sessions.find((s) => s.id === entry.sessionId);
  const back = session && session.endedAt === undefined ? '/session' : `/sessions/${entry.sessionId}`;
  const isDone = entry.doneAt !== undefined;
  const setsCount = Math.max(1, ...entry.results.filter((r) => !r.skipped).map((r) => r.sets.length));
  const step = exercise?.increment || 5;

  const change = (personId: string | undefined, fn: (r: PersonResult) => PersonResult) =>
    updateResults(entry.id, fn, personId);

  const done = async () => {
    await finishEntry(entry.id);
    vibrate(40);
    go(back);
  };

  const remove = async () => {
    if (!confirm(isDone ? 'Delete this exercise from the log?' : 'Cancel this exercise?')) return;
    await deleteEntry(entry.id);
    go(back);
  };

  const editingResult = editing && entry.results.find((r) => r.personId === editing.personId);
  const editingSet = editingResult?.sets[editing?.index ?? -1];

  return (
    <>
      <Header title={exercise?.name ?? 'Exercise'} back={back} />
      <main class="with-footer">
        <div class="sets-line">
          <span>Sets</span>
          <Stepper
            value={setsCount}
            step={1}
            min={1}
            label="sets"
            onChange={(n) => change(undefined, (r) => (r.skipped ? r : setCount(r, n)))}
          />
        </div>

        {entry.results.map((r) => {
          const person = data.person(r.personId);
          if (!person) return null;
          return (
            <PersonCard
              key={r.personId}
              data={data}
              entry={entry}
              exercise={exercise}
              person={person}
              result={r}
              step={step}
              onChange={(fn) => change(r.personId, fn)}
              onEditSet={(index) => setEditing({ personId: r.personId, index })}
              onNotes={() => setNotesFor(r.personId)}
            />
          );
        })}

        <button type="button" class="link danger center" onClick={remove}>
          {isDone ? 'Delete from log' : 'Cancel this exercise'}
        </button>
      </main>

      <footer class="footer">
        <button type="button" class="primary huge" onClick={done}>
          {isDone ? 'Save' : '✓ Done'}
        </button>
      </footer>

      {editing && editingResult && editingSet && (
        <Sheet
          title={`${data.person(editing.personId)?.name} · set ${editing.index + 1}`}
          onClose={() => setEditing(null)}
        >
          <div class="field">
            <span>Weight (lb)</span>
            <Stepper
              big
              value={editingSet.weight}
              step={step}
              label="weight"
              onChange={(w) =>
                change(editing.personId, (r) => editSet(r, editing.index, { ...editingSet, weight: w }))
              }
            />
            <p class="small muted">A weight change also applies to the sets after this one.</p>
          </div>
          <div class="field">
            <span>Reps</span>
            <Stepper
              big
              value={editingSet.reps}
              step={1}
              label="reps"
              onChange={(n) =>
                change(editing.personId, (r) => editSet(r, editing.index, { ...editingSet, reps: n }))
              }
            />
          </div>
          <button type="button" class="primary" onClick={() => setEditing(null)}>
            OK
          </button>
        </Sheet>
      )}

      {notesFor && exercise && (
        <NotesSheet data={data} exercise={exercise} personId={notesFor} onClose={() => setNotesFor(null)} />
      )}
    </>
  );
}

function PersonCard(props: {
  data: AppData;
  entry: Entry;
  exercise: Exercise | undefined;
  person: Person;
  result: PersonResult;
  step: number;
  onChange: (fn: (r: PersonResult) => PersonResult) => void;
  onEditSet: (index: number) => void;
  onNotes: () => void;
}) {
  const { result: r, person, step } = props;
  const profile = props.exercise ? props.data.profile(props.exercise.id, person.id) : undefined;

  const header = (
    <div class="card-head">
      <h3>{person.name}</h3>
      <button
        type="button"
        class={`chip${r.skipped ? ' on' : ''}`}
        onClick={() => props.onChange((x) => ({ ...x, skipped: !x.skipped }))}
      >
        {r.skipped ? 'Skipped' : 'Skip'}
      </button>
    </div>
  );

  if (r.skipped) return <section class="card skipped">{header}</section>;

  const suggestionLine = () => {
    if (r.previousWeight === null) return <span class="muted">First time: set the starting weight.</span>;
    if (r.suggestedWeight !== null && r.plannedWeight === r.suggestedWeight) {
      return (
        <>
          <span class="up">
            ↑ +{round(r.suggestedWeight - r.previousWeight)} from {r.previousWeight}
          </span>
          <button
            type="button"
            class="chip"
            onClick={() => props.onChange((x) => setPlannedWeight(x, r.previousWeight ?? x.plannedWeight))}
          >
            Keep {r.previousWeight}
          </button>
        </>
      );
    }
    if (r.suggestedWeight !== null) {
      return (
        <>
          <span class="muted">Last: {r.previousWeight}</span>
          <button
            type="button"
            class="chip"
            onClick={() => props.onChange((x) => setPlannedWeight(x, r.suggestedWeight ?? x.plannedWeight))}
          >
            Try {r.suggestedWeight}
          </button>
        </>
      );
    }
    return <span class="muted">Same as last time ({r.previousWeight})</span>;
  };

  const auto = deriveOutcome(r);

  return (
    <section class="card">
      {header}
      <Stepper
        big
        value={r.plannedWeight}
        step={step}
        unit="lb"
        label={`${person.name} weight`}
        onChange={(w) => props.onChange((x) => setPlannedWeight(x, w))}
      />
      <div class="suggest">{suggestionLine()}</div>

      <div class="reps-line">
        <span>Target reps</span>
        <Stepper
          value={r.targetReps}
          step={1}
          min={1}
          label={`${person.name} target reps`}
          onChange={(n) => props.onChange((x) => setTargetReps(x, n))}
        />
      </div>

      <div class="sets">
        {r.sets.map((s, i) => {
          const missed = s.reps < r.targetReps || s.weight < r.plannedWeight;
          return (
            <button
              key={i}
              type="button"
              class={`set${missed ? ' missed' : ''}`}
              onClick={() => props.onEditSet(i)}
            >
              <small class="set-label">Set {i + 1}</small>
              {s.weight}×{s.reps}
            </button>
          );
        })}
      </div>

      <button type="button" class="notes" onClick={props.onNotes}>
        {profile?.setup ? <span>⚙ {profile.setup}</span> : <span class="muted">⚙ Add machine setup</span>}
        {profile?.note && <span class="note">📝 {profile.note}</span>}
      </button>

      <div class="outcome">
        <button
          type="button"
          class={`chip big ${r.outcome === 'success' ? 'ok' : 'fail'}`}
          onClick={() =>
            props.onChange((x) => ({
              ...x,
              outcome: x.outcome === 'success' ? 'failed' : 'success',
              outcomeOverridden: true,
            }))
          }
        >
          {r.outcome === 'success' ? '✓ Success' : '✗ Missed'}
        </button>
        {r.outcomeOverridden && r.outcome !== auto && (
          <button
            type="button"
            class="link small"
            onClick={() => props.onChange((x) => withOutcome({ ...x, outcomeOverridden: false }))}
          >
            reset to auto
          </button>
        )}
      </div>
    </section>
  );
}

function NotesSheet(props: { data: AppData; exercise: Exercise; personId: string; onClose: () => void }) {
  const profile = props.data.profile(props.exercise.id, props.personId);
  const [setup, setSetup] = useState(profile.setup);
  const [note, setNote] = useState(profile.note);
  const save = async () => {
    await saveProfile({ ...profile, setup: setup.trim(), note: note.trim() });
    props.onClose();
  };
  return (
    <Sheet
      title={`${props.data.person(props.personId)?.name} · ${props.exercise.name}`}
      onClose={props.onClose}
    >
      <label class="field">
        <span>Machine setup</span>
        <textarea
          rows={2}
          value={setup}
          placeholder="Seat 4, back pad 2…"
          onInput={(e) => setSetup(e.currentTarget.value)}
        />
      </label>
      <label class="field">
        <span>Note</span>
        <textarea rows={2} value={note} onInput={(e) => setNote(e.currentTarget.value)} />
      </label>
      <button type="button" class="primary" onClick={save}>
        Save
      </button>
    </Sheet>
  );
}

const round = (v: number) => Math.round(v * 100) / 100;
