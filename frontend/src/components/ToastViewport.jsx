import React from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, m } from 'motion/react';
import { X } from 'lucide-react';
import { useToast } from '../context/ToastContext';

const DEFINITIVE_FAILURE_STATUSES = new Set([403, 404, 409, 410]);

export default function ToastViewport() {
  const { toasts, dismissToast, updateToast, pauseToast, resumeToast, holdToast } = useToast();

  async function runAction(toast) {
    if (!toast.action || toast.busy || toast.action.disabled) return;
    // Keep the toast alive while the request runs, regardless of remaining TTL.
    pauseToast(toast.id);
    updateToast(toast.id, { busy: true, error: '' });
    try {
      const result = await toast.action.onClick();
      if (result === false) {
        updateToast(toast.id, { busy: false });
        resumeToast(toast.id);
        return;
      }
      updateToast(toast.id, { busy: false, expanded: false });
      if (toast.dismissOnAction !== false) dismissToast(toast.id);
    } catch (err) {
      // Expired, conflicting, or forbidden undo requests can never succeed on
      // retry. Keep the message visible and disable the stale action.
      const definitive = DEFINITIVE_FAILURE_STATUSES.has(Number(err?.status));
      holdToast(toast.id);
      updateToast(toast.id, {
        busy: false,
        error: err?.message || 'The action could not be completed.',
        ...(definitive ? { action: { ...toast.action, disabled: true } } : {}),
      });
    }
  }

  const content = (
    <div className="toast-viewport" aria-live="polite" aria-relevant="additions text">
      <AnimatePresence initial={false}>
        {toasts.map((toast) => (
          <m.div
            key={toast.id}
            layout
            initial={{ opacity: 0, y: 14, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.98 }}
            transition={{ type: 'spring', stiffness: 460, damping: 36, mass: 0.8 }}
            className={`toast toast-${toast.tone}`}
            role={toast.tone === 'danger' ? 'alert' : 'status'}
            onMouseEnter={() => pauseToast(toast.id)}
            onMouseLeave={() => resumeToast(toast.id)}
            onFocus={() => pauseToast(toast.id)}
            onBlur={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget)) {
                resumeToast(toast.id);
              }
            }}
          >
            <div className="toast-body">
              {toast.title && <div className="toast-title">{toast.title}</div>}
              {toast.message && <div className="toast-message">{toast.message}</div>}
              {toast.error && (
                <div className="toast-message" role="alert" style={{ color: 'var(--danger)', marginTop: 4 }}>
                  {toast.error}
                </div>
              )}
            </div>
            <div className="toast-actions">
              {toast.action && (
                <button
                  type="button"
                  className="toast-undo"
                  disabled={toast.busy || toast.action.disabled}
                  onClick={() => runAction(toast)}
                >
                  {toast.busy ? (toast.busyLabel || 'Working…') : toast.action.label}
                </button>
              )}
              <button
                type="button"
                className="toast-close"
                aria-label="Dismiss notification"
                onClick={() => dismissToast(toast.id)}
                disabled={toast.busy}
              >
                <X size={15} />
              </button>
            </div>
          </m.div>
        ))}
      </AnimatePresence>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(content, document.body) : content;
}
