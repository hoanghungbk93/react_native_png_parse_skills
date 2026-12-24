import Constants from 'expo-constants';
import * as Updates from 'expo-updates';
import { useEffect } from 'react';
import { AppState } from 'react-native';

/**
 * A new OTA applies by itself, nobody has to close and reopen the app:
 * - just opened, or just back in the app (first seconds): download and reload right away;
 * - in the middle of something: only download; it applies the next time the app comes back;
 * - during a workout (holdUpdates): never reload, unlocking the phone must not lose the session.
 */
const APPLY_WINDOW_MS = 8000;
const POLL_MS = 15 * 60 * 1000;

let activeAt = 0;
let ready = false; // downloaded, waiting to be applied
let busy = false;
let holds = 0;

/** Keep the app from reloading until the returned function is called. */
export function holdUpdates(): () => void {
  holds += 1;
  let released = false;
  return () => {
    if (!released) holds -= 1;
    released = true;
  };
}

async function check() {
  if (__DEV__ || !Updates.isEnabled || busy) return;
  busy = true;
  try {
    if (!ready) {
      const found = await Updates.checkForUpdateAsync();
      if (found.isAvailable) ready = (await Updates.fetchUpdateAsync()).isNew;
    }
    if (ready && !holds && Date.now() - activeAt < APPLY_WINDOW_MS) {
      ready = false;
      await Updates.reloadAsync();
    }
  } catch {
    // offline or server hiccup: try again next time
  } finally {
    busy = false;
  }
}

export function useOtaUpdates() {
  useEffect(() => {
    const active = () => {
      activeAt = Date.now();
      void check();
    };
    active();
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') active();
    });
    const poll = setInterval(() => {
      if (AppState.currentState === 'active') void check();
    }, POLL_MS);
    return () => {
      sub.remove();
      clearInterval(poll);
    };
  }, []);
}

export function otaInfo(): { updateId: string | null; createdAt: Date | null; channel: string | null } {
  const embeddedChannel = (
    Constants.expoConfig as { updates?: { requestHeaders?: Record<string, string> } } | null
  )?.updates?.requestHeaders?.['expo-channel-name'];
  return {
    updateId: Updates.updateId ?? null,
    createdAt: Updates.createdAt ?? null,
    channel: Updates.channel ?? embeddedChannel ?? null,
  };
}
