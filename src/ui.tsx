import type { ComponentChildren } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import type { Outcome } from './db';
import { go } from './hooks';

export const PERSON_COLORS = ['#1f6feb', '#d9480f', '#2f9e44', '#9c36b5'];

export function Header(props: { title: string; back?: string; right?: ComponentChildren }) {
  return (
    <header class="bar">
      {props.back !== undefined ? (
        <button type="button" class="icon" aria-label="Back" onClick={() => go(props.back ?? '/')}>
          ‹
        </button>
      ) : (
        <span class="icon-spacer" />
      )}
      <h1>{props.title}</h1>
      <div class="bar-right">{props.right ?? <span class="icon-spacer" />}</div>
    </header>
  );
}

export function Stepper(props: {
  value: number;
  step: number;
  min?: number;
  onChange: (v: number) => void;
  unit?: string;
  label?: string;
  big?: boolean;
}) {
  const min = props.min ?? 0;
  const [text, setText] = useState(String(props.value));
  useEffect(() => setText(String(props.value)), [props.value]);
  const commit = (raw: string) => {
    const v = Number.parseFloat(raw.replace(',', '.'));
    if (Number.isFinite(v)) props.onChange(Math.max(min, v));
    else setText(String(props.value));
  };
  return (
    <div class={`stepper${props.big ? ' big' : ''}`}>
      <button
        type="button"
        aria-label={`Decrease ${props.label ?? ''}`}
        onClick={() => props.onChange(Math.max(min, round(props.value - props.step)))}
      >
        −
      </button>
      <label>
        <input
          inputMode="decimal"
          aria-label={props.label}
          value={text}
          onFocus={(e) => e.currentTarget.select()}
          onInput={(e) => setText(e.currentTarget.value)}
          onBlur={(e) => commit(e.currentTarget.value)}
          onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
        />
        {props.unit && <span class="unit">{props.unit}</span>}
      </label>
      <button
        type="button"
        aria-label={`Increase ${props.label ?? ''}`}
        onClick={() => props.onChange(round(props.value + props.step))}
      >
        +
      </button>
    </div>
  );
}

const round = (v: number) => Math.round(v * 100) / 100;

export function Sheet(props: { title: string; onClose: () => void; children: ComponentChildren }) {
  return (
    <>
      <button type="button" class="sheet-backdrop" aria-label="Close" onClick={props.onClose} />
      <div class="sheet" role="dialog" aria-label={props.title}>
        <div class="sheet-head">
          <h2>{props.title}</h2>
          <button type="button" class="link" onClick={props.onClose}>
            Close
          </button>
        </div>
        {props.children}
      </div>
    </>
  );
}

export function OutcomeMark(props: { outcome: Outcome | null; streak?: number }) {
  if (props.outcome === null) return <span class="mark none">new</span>;
  if (props.outcome === 'failed') return <span class="mark fail">✗</span>;
  return <span class="mark ok">✓{props.streak && props.streak > 1 ? `×${props.streak}` : ''}</span>;
}

export const fmtWeight = (w: number | null | undefined) => (w === null || w === undefined ? '—' : `${w}`);

export function fmtDate(
  ts: number,
  opts: Intl.DateTimeFormatOptions = { weekday: 'short', month: 'short', day: 'numeric' },
) {
  return new Date(ts).toLocaleDateString(undefined, opts);
}

export function fmtTime(ts: number) {
  return new Date(ts).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
}

export interface Series {
  name: string;
  color: string;
  points: { x: number; y: number }[];
}

/** Small line chart over time; one line per person. */
export function LineChart(props: { series: Series[]; unit?: string }) {
  const all = props.series.flatMap((s) => s.points);
  if (new Set(all.map((p) => p.x)).size < 2) {
    return <p class="muted small">The chart shows up after two sessions.</p>;
  }
  const W = 320;
  const H = 140;
  const pad = { l: 34, r: 8, t: 10, b: 20 };
  const xs = all.map((p) => p.x);
  const ys = all.map((p) => p.y);
  const [x0, x1] = [Math.min(...xs), Math.max(...xs)];
  let [y0, y1] = [Math.min(...ys), Math.max(...ys)];
  if (y0 === y1) [y0, y1] = [y0 - 5, y1 + 5];
  const sx = (x: number) => pad.l + ((x - x0) / (x1 - x0 || 1)) * (W - pad.l - pad.r);
  const sy = (y: number) => pad.t + (1 - (y - y0) / (y1 - y0)) * (H - pad.t - pad.b);
  return (
    <figure class="chart">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Progress chart">
        <line x1={pad.l} x2={W - pad.r} y1={sy(y0)} y2={sy(y0)} class="axis" />
        <text x={pad.l - 4} y={sy(y1) + 4} class="tick" text-anchor="end">
          {round(y1)}
        </text>
        <text x={pad.l - 4} y={sy(y0) + 4} class="tick" text-anchor="end">
          {round(y0)}
        </text>
        <text x={pad.l} y={H - 4} class="tick">
          {fmtDate(x0, { month: 'short', day: 'numeric' })}
        </text>
        <text x={W - pad.r} y={H - 4} class="tick" text-anchor="end">
          {fmtDate(x1, { month: 'short', day: 'numeric' })}
        </text>
        {props.series.map((s) => (
          <g key={s.name}>
            <polyline
              fill="none"
              stroke={s.color}
              stroke-width="2.5"
              stroke-linejoin="round"
              points={s.points.map((p) => `${sx(p.x)},${sy(p.y)}`).join(' ')}
            />
            {s.points.map((p) => (
              <circle key={p.x} cx={sx(p.x)} cy={sy(p.y)} r="3" fill={s.color} />
            ))}
          </g>
        ))}
      </svg>
      <figcaption>
        {props.series.map((s) => (
          <span key={s.name} class="legend">
            <i style={{ background: s.color }} />
            {s.name}
          </span>
        ))}
      </figcaption>
    </figure>
  );
}
