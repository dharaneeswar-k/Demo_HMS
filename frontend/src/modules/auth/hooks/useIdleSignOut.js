import { useEffect, useRef } from 'react';
import { useDispatch } from 'react-redux';
import { authApi } from '../api/authApi.js';

const ACTIVITY = ['mousedown', 'mousemove', 'keydown', 'touchstart', 'wheel', 'scroll'];
const CHECK_EVERY_MS = 10_000;
/** While the user is active but not calling the server (typing a long form), tell the server every few minutes. */
export const KEEP_ALIVE_MS = 4 * 60_000;

/** "15 minutes", "1 minute", "40 seconds" - the same wording as the server. */
export function describeDuration(seconds) {
  if (seconds >= 60 && seconds % 60 === 0) {
    const m = seconds / 60;
    return `${m} minute${m === 1 ? '' : 's'}`;
  }
  return `${seconds} second${seconds === 1 ? '' : 's'}`;
}

/**
 * Signs out after `idleSeconds` without mouse, keyboard or touch activity (compliance review: shared counters).
 * The server ends idle sessions too; this makes the screen leave at the same moment instead of on the next click.
 */
export function useIdleSignOut(idleSeconds) {
  const dispatch = useDispatch();
  const lastActivity = useRef(0);
  const lastPing = useRef(0);

  useEffect(() => {
    if (!idleSeconds) return undefined;
    lastActivity.current = Date.now();
    lastPing.current = Date.now();

    const onActivity = () => {
      const now = Date.now();
      lastActivity.current = now;
      if (now - lastPing.current >= KEEP_ALIVE_MS) {
        lastPing.current = now;
        dispatch(authApi.endpoints.me.initiate(undefined, { forceRefetch: true, subscribe: false }));
      }
    };
    ACTIVITY.forEach((e) => window.addEventListener(e, onActivity, { passive: true }));

    const timer = setInterval(() => {
      if (Date.now() - lastActivity.current >= idleSeconds * 1000) {
        clearInterval(timer);
        dispatch(authApi.endpoints.logout.initiate({
          notice: `You were signed out after ${describeDuration(idleSeconds)} without activity. Please sign in again.`,
        }));
      }
    }, CHECK_EVERY_MS);

    return () => {
      clearInterval(timer);
      ACTIVITY.forEach((e) => window.removeEventListener(e, onActivity));
    };
  }, [idleSeconds, dispatch]);
}
