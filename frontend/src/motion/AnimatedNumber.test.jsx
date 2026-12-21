import React, { Profiler } from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import AnimatedNumber from './AnimatedNumber';

function mockMatchMedia(reduced) {
  window.matchMedia = vi.fn().mockImplementation((query) => ({
    matches: query.includes('prefers-reduced-motion') ? reduced : false,
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  }));
}

const inr = (v) =>
  `₹${Number(v).toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;

describe('AnimatedNumber', () => {
  it('shows the final value immediately under reduced motion and exposes aria-label', () => {
    mockMatchMedia(true);
    render(
      <AnimatedNumber
        value={12345}
        animateOnMount
        prefix="₹"
        format={(v) => Number(v).toLocaleString('en-IN', { maximumFractionDigits: 0 })}
      />
    );
    const node = screen.getByLabelText('₹12,345');
    expect(node).toHaveTextContent('₹12,345');
  });

  it('updates text without React rerenders per animation frame', async () => {
    mockMatchMedia(false);
    const onRender = vi.fn();
    const onRenderStable = (...args) => onRender(...args);
    const { rerender } = render(
      <Profiler id="animated" onRender={onRenderStable}>
        <AnimatedNumber value={0} format={(v) => String(Math.round(v))} />
      </Profiler>
    );
    onRender.mockClear();

    rerender(
      <Profiler id="animated" onRender={onRenderStable}>
        <AnimatedNumber value={1000} format={(v) => String(Math.round(v))} />
      </Profiler>
    );

    await waitFor(
      () => expect(screen.getByText('1000')).toBeInTheDocument(),
      { timeout: 1500 }
    );
    // One React commit for the prop change; subsequent frames are DOM-only.
    expect(onRender).toHaveBeenCalledTimes(1);
    expect(screen.getByLabelText('1000')).toBeInTheDocument();
  });
});
