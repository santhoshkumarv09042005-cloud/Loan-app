import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import ToastViewport from '../components/ToastViewport';

const ToastContext = createContext(null);

/**
 * Toast lifecycle with pause/resume support for hover, focus, and async
 * actions. Toasts are also cleared when the signed-in workspace identity
 * changes so an undo action never outlives the session that created it.
 */
export function ToastProvider({ children, resetKey = '' }) {
  const [toasts, setToasts] = useState([]);
  const seq = useRef(0);
  const timers = useRef(new Map());
  const lastResetKey = useRef(resetKey);

  const stopTimer = useCallback((id) => {
    const entry = timers.current.get(id);
    if (entry?.handle) clearTimeout(entry.handle);
    timers.current.delete(id);
  }, []);

  const dismissToast = useCallback((id) => {
    stopTimer(id);
    setToasts((list) => list.filter((t) => t.id !== id));
  }, [stopTimer]);

  const clearToasts = useCallback(() => {
    for (const entry of timers.current.values()) {
      if (entry?.handle) clearTimeout(entry.handle);
    }
    timers.current.clear();
    setToasts([]);
  }, []);

  const scheduleTimer = useCallback((id, ms) => {
    if (!(ms > 0)) return;
    const entry = {
      remaining: ms,
      startedAt: Date.now(),
      paused: false,
      handle: null,
    };
    entry.handle = setTimeout(() => {
      dismissToast(id);
    }, ms);
    timers.current.set(id, entry);
  }, [dismissToast]);

  const pauseToast = useCallback((id) => {
    const entry = timers.current.get(id);
    if (!entry || entry.paused) return;
    if (entry.handle) clearTimeout(entry.handle);
    entry.handle = null;
    const elapsed = Date.now() - entry.startedAt;
    entry.remaining = Math.max(0, entry.remaining - elapsed);
    entry.paused = true;
  }, []);

  const resumeToast = useCallback((id) => {
    const entry = timers.current.get(id);
    if (!entry || !entry.paused) return;
    if (entry.remaining <= 0) {
      dismissToast(id);
      return;
    }
    entry.paused = false;
    entry.startedAt = Date.now();
    entry.handle = setTimeout(() => {
      dismissToast(id);
    }, entry.remaining);
  }, [dismissToast]);

  const holdToast = useCallback((id) => {
    stopTimer(id);
  }, [stopTimer]);

  const pushToast = useCallback((toast) => {
    const id = toast.id || `toast-${++seq.current}`;
    const item = { id, tone: 'info', duration: 0, ...toast };
    stopTimer(id);
    setToasts((list) => [...list.filter((t) => t.id !== id), item]);
    if (item.duration > 0) scheduleTimer(id, item.duration);
    return id;
  }, [scheduleTimer, stopTimer]);

  const updateToast = useCallback((id, patch) => {
    setToasts((list) => list.map((t) => (t.id === id ? { ...t, ...patch } : t)));
  }, []);

  // Invalidate pending undo actions and timers when the user, organization,
  // or managed support session changes. The initial mount keeps its toasts.
  useEffect(() => {
    if (lastResetKey.current === resetKey) return;
    lastResetKey.current = resetKey;
    clearToasts();
  }, [resetKey, clearToasts]);

  useEffect(() => () => {
    for (const entry of timers.current.values()) {
      if (entry?.handle) clearTimeout(entry.handle);
    }
    timers.current.clear();
  }, []);

  const value = useMemo(
    () => ({
      toasts,
      pushToast,
      updateToast,
      dismissToast,
      clearToasts,
      pauseToast,
      resumeToast,
      holdToast,
    }),
    [toasts, pushToast, updateToast, dismissToast, clearToasts, pauseToast, resumeToast, holdToast]
  );

  return (
    <ToastContext.Provider value={value}>
      {children}
      <ToastViewport />
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used within ToastProvider');
  return ctx;
}
