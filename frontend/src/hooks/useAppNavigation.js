import { useCallback, useEffect, useRef, useState } from 'react';

const HISTORY_KEY = 'financeproTab';

/**
 * History-aware tab navigation for the single-page workspace shell.
 * Direction is derived from the configured navigation order, not from browser
 * history order (which is not meaningful after a non-linear sequence of clicks).
 */
export default function useAppNavigation({ allowedIds = [], defaultTab, enabled = false, resetKey = '' }) {
  const allowedRef = useRef(allowedIds);
  allowedRef.current = allowedIds;
  const enabledRef = useRef(enabled);
  enabledRef.current = enabled;
  const defaultRef = useRef(defaultTab);
  defaultRef.current = defaultTab;

  const [nav, setNav] = useState({ tab: defaultTab, direction: 1, seq: 0 });
  const navRef = useRef(nav);
  navRef.current = nav;

  const scrollPositions = useRef(new Map());
  const sessionInitialized = useRef(false);
  const activeResetKey = useRef(resetKey);

  const writeHistory = useCallback((tab, seq, replace = false) => {
    if (!enabledRef.current || typeof window === 'undefined' || !window.history) return;
    try {
      const state = { ...(window.history.state || {}), [HISTORY_KEY]: { tab, seq } };
      if (replace) window.history.replaceState(state, '');
      else window.history.pushState(state, '');
    } catch {
      // History can be unavailable in sandboxed frames. Navigation still works.
    }
  }, []);

  const directionFor = useCallback((next, current) => {
    const ids = allowedRef.current;
    const from = ids.indexOf(current);
    const to = ids.indexOf(next);
    if (from === -1 || to === -1) return 1;
    return to >= from ? 1 : -1;
  }, []);

  const commit = useCallback((nextState, historyMode = 'push') => {
    navRef.current = nextState;
    setNav(nextState);
    if (historyMode) writeHistory(nextState.tab, nextState.seq, historyMode === 'replace');
  }, [writeHistory]);

  const navigate = useCallback(
    (next, options = {}) => {
      const current = navRef.current;
      if (!next || next === current.tab) return;
      const ids = allowedRef.current;
      // Before the nav list is available, still allow explicit navigation.
      if (ids.length > 0 && !ids.includes(next) && !options.force) return;

      if (typeof window !== 'undefined') {
        scrollPositions.current.set(current.tab, window.scrollY || 0);
      }
      const direction = options.direction ?? directionFor(next, current.tab);
      commit(
        { tab: next, direction, seq: current.seq + 1 },
        options.replace ? 'replace' : 'push'
      );
    },
    [commit, directionFor]
  );

  const reset = useCallback(
    (tab, options = {}) => {
      scrollPositions.current.clear();
      const nextTab = tab || defaultRef.current;
      const current = navRef.current;
      commit({ tab: nextTab, direction: 1, seq: current.seq + 1 }, 'replace');
      if (options.scrollTop && typeof window !== 'undefined') window.scrollTo(0, 0);
    },
    [commit]
  );

  // Replace the current history entry with the initial session state. On a
  // reload, restore a saved tab only if it is still permitted for this role.
  useEffect(() => {
    if (!enabled) {
      if (sessionInitialized.current) {
        sessionInitialized.current = false;
        scrollPositions.current.clear();
        try {
          window.history.replaceState(
            { ...(window.history.state || {}), [HISTORY_KEY]: undefined },
            ''
          );
        } catch {
          // ignore
        }
      }
      activeResetKey.current = resetKey;
      return;
    }

    const keyChanged = activeResetKey.current !== resetKey;
    if (sessionInitialized.current && !keyChanged) return;
    // On a real identity/workspace switch, always land on the new role's
    // default page. Saved history tabs are only restored across reloads of the
    // same session (when the hook was not re-enabled after a logout).
    const identityReset = sessionInitialized.current && keyChanged;
    activeResetKey.current = resetKey;
    sessionInitialized.current = true;
    scrollPositions.current.clear();

    let initial = defaultRef.current;
    const savedTab = window.history?.state?.[HISTORY_KEY]?.tab;
    if (
      !identityReset &&
      savedTab &&
      (allowedRef.current.length === 0 || allowedRef.current.includes(savedTab))
    ) {
      initial = savedTab;
    }
    const current = navRef.current;
    commit({ tab: initial, direction: 1, seq: current.seq + 1 }, 'replace');
  }, [enabled, resetKey, commit]);

  // Browser back/forward moves within the recorded workspace history.
  useEffect(() => {
    if (!enabled || typeof window === 'undefined') return undefined;
    const previousRestoration = window.history.scrollRestoration;
    try {
      window.history.scrollRestoration = 'manual';
    } catch {
      // ignore
    }

    const onPopState = (event) => {
      const current = navRef.current;
      const state = event.state?.[HISTORY_KEY];
      const savedTab = state?.tab;
      const ids = allowedRef.current;
      const permitted = savedTab && (ids.length === 0 || ids.includes(savedTab));
      const next = permitted ? savedTab : defaultRef.current;
      if (next === current.tab) return;

      scrollPositions.current.set(current.tab, window.scrollY || 0);
      const direction = permitted ? directionFor(next, current.tab) : 1;
      const nextState = { tab: next, direction, seq: current.seq + 1 };
      navRef.current = nextState;
      setNav(nextState);
      if (!permitted) writeHistory(next, nextState.seq, true);
    };

    window.addEventListener('popstate', onPopState);
    return () => {
      window.removeEventListener('popstate', onPopState);
      try {
        window.history.scrollRestoration = previousRestoration || 'auto';
      } catch {
        // ignore
      }
    };
  }, [enabled, directionFor, writeHistory]);

  // Restore the saved scroll offset after the incoming page has committed.
  useEffect(() => {
    if (!enabled || typeof window === 'undefined') return undefined;
    const frame = requestAnimationFrame(() => {
      const target = scrollPositions.current.get(nav.tab) || 0;
      window.scrollTo({ top: target, left: 0, behavior: 'instant' });
    });
    return () => cancelAnimationFrame(frame);
  }, [enabled, nav.tab, nav.seq]);

  return [nav.tab, navigate, nav.direction, reset];
}
