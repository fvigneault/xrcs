import { useRegisterSW } from 'virtual:pwa-register/preact';
import { useEffect, useRef } from 'preact/hooks';
import { useAll } from './data';
import { useRoute, useWakeLock } from './hooks';
import { EntryScreen } from './screens/entry';
import { ExerciseScreen } from './screens/exercise';
import { FinishScreen, SessionDetail } from './screens/finish';
import { Home } from './screens/home';
import { SessionScreen } from './screens/session';
import { SettingsScreen, SetupScreen } from './screens/settings';

export function App() {
  const data = useAll();
  const route = useRoute();
  const registration = useRef<ServiceWorkerRegistration | undefined>(undefined);
  const {
    needRefresh: [needRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW: (_url, reg) => {
      registration.current = reg;
    },
  });

  const hasPeople = (data?.people.length ?? 0) > 0;
  useWakeLock(data?.activeSession !== undefined);

  useEffect(() => {
    // Ask once there is data worth keeping; Chrome grants it silently for installed apps.
    if (hasPeople) void navigator.storage?.persist?.();
  }, [hasPeople]);

  if (!data) return null;

  const checkUpdate = () => {
    void registration.current?.update();
  };

  const screen = () => {
    if (!hasPeople) return <SetupScreen />;
    const [page, id] = route;
    switch (page) {
      case 'session':
        return <SessionScreen data={data} />;
      case 'entry':
        return <EntryScreen data={data} id={id ?? ''} />;
      case 'finish':
        return <FinishScreen data={data} />;
      case 'exercise':
        return <ExerciseScreen data={data} id={id ?? ''} />;
      case 'sessions':
        return <SessionDetail data={data} id={id ?? ''} />;
      case 'settings':
        return <SettingsScreen data={data} onCheckUpdate={checkUpdate} />;
      default:
        return <Home data={data} />;
    }
  };

  return (
    <>
      {needRefresh && (
        <div class="update" role="status">
          <span>A new version is ready.</span>
          <button type="button" onClick={() => updateServiceWorker(true)}>
            Reload
          </button>
        </div>
      )}
      {screen()}
    </>
  );
}
