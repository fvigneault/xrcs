import { useEffect, useState } from 'preact/hooks';

/** Re-runs a Dexie query whenever the tables it reads change. `undefined` while loading. */
export { useLiveQuery as useLive } from 'dexie-react-hooks';

const readRoute = () => location.hash.replace(/^#\/?/, '').split('/').filter(Boolean);

export function useRoute(): string[] {
  const [parts, setParts] = useState(readRoute);
  useEffect(() => {
    const on = () => {
      setParts(readRoute());
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return parts;
}

export function go(path: string): void {
  location.hash = path;
}

/** Keeps the screen on while `active`, re-acquiring the lock when the app comes back to the foreground. */
export function useWakeLock(active: boolean): void {
  useEffect(() => {
    if (!active || !('wakeLock' in navigator)) return;
    let lock: WakeLockSentinel | undefined;
    let cancelled = false;
    const acquire = async () => {
      if (document.visibilityState !== 'visible' || (lock && !lock.released)) return;
      try {
        const l = await navigator.wakeLock.request('screen');
        if (cancelled) await l.release();
        else lock = l;
      } catch {
        // Denied (battery saver, etc.): the app still works, the screen may just dim.
      }
    };
    void acquire();
    document.addEventListener('visibilitychange', acquire);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', acquire);
      void lock?.release();
    };
  }, [active]);
}

export function vibrate(ms = 30): void {
  navigator.vibrate?.(ms);
}
