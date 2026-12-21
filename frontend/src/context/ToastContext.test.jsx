import React, { useState } from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, act, waitFor } from '@testing-library/react';
import { ToastProvider, useToast } from './ToastContext';
import MotionProvider from '../motion/MotionProvider';

function Harness({ action }) {
  const { toasts, pushToast } = useToast();
  return (
    <div>
      <div data-testid="count">{toasts.length}</div>
      <button
        onClick={() =>
          pushToast({
            id: 'undo-test',
            title: 'Deleted',
            duration: 1000,
            action: action || { label: 'Undo', onClick: vi.fn() },
          })
        }
      >
        push
      </button>
    </div>
  );
}

function renderToasts({ action, resetKey = 'a' } = {}) {
  return render(
    <MotionProvider>
      <ToastProvider resetKey={resetKey}>
        <Harness action={action} />
      </ToastProvider>
    </MotionProvider>
  );
}

describe('ToastProvider', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('pauses the auto-dismiss timer on hover and resumes with the remaining time', () => {
    vi.useFakeTimers();
    renderToasts();
    fireEvent.click(screen.getByText('push'));
    expect(screen.getByTestId('count')).toHaveTextContent('1');

    act(() => vi.advanceTimersByTime(600));
    const toast = document.querySelector('.toast');
    expect(toast).toBeTruthy();
    fireEvent.mouseEnter(toast);

    act(() => vi.advanceTimersByTime(5000));
    expect(screen.getByTestId('count')).toHaveTextContent('1');

    fireEvent.mouseLeave(toast);
    act(() => vi.advanceTimersByTime(399));
    expect(screen.getByTestId('count')).toHaveTextContent('1');
    act(() => vi.advanceTimersByTime(1));
    expect(screen.getByTestId('count')).toHaveTextContent('0');
  });

  it('clears pending toasts whenever the workspace/session identity changes', () => {
    const { rerender } = renderToasts({ resetKey: 'user-1:org-1:none' });
    fireEvent.click(screen.getByText('push'));
    expect(screen.getByTestId('count')).toHaveTextContent('1');

    rerender(
      <MotionProvider>
        <ToastProvider resetKey="user-2:org-1:none">
          <Harness />
        </ToastProvider>
      </MotionProvider>
    );
    expect(screen.getByTestId('count')).toHaveTextContent('0');
  });

  it('keeps an expired undo action visible and disables it after a definitive failure', async () => {
    const action = {
      label: 'Undo',
      onClick: vi.fn().mockRejectedValue(
        Object.assign(new Error('Undo expired'), { status: 410, data: { code: 'UNDO_EXPIRED' } })
      ),
    };
    renderToasts({ action });
    fireEvent.click(screen.getByText('push'));
    const button = document.querySelector('.toast-undo');
    expect(button).not.toBeDisabled();

    fireEvent.click(button);
    await waitFor(() => expect(screen.getByText('Undo expired')).toBeInTheDocument());
    expect(action.onClick).toHaveBeenCalledTimes(1);
    expect(document.querySelector('.toast-undo')).toBeDisabled();
    expect(screen.getByTestId('count')).toHaveTextContent('1');
  });

  it('dismisses the toast after a successful undo action', async () => {
    const action = { label: 'Undo', onClick: vi.fn().mockResolvedValue(undefined) };
    renderToasts({ action });
    fireEvent.click(screen.getByText('push'));
    fireEvent.click(document.querySelector('.toast-undo'));
    await waitFor(() => expect(screen.getByTestId('count')).toHaveTextContent('0'));
  });
});
