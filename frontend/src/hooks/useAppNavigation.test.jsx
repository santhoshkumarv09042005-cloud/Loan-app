import React from 'react';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import useAppNavigation from './useAppNavigation';
import useDirectionalTabs from './useDirectionalTabs';

const ALLOWED = ['dashboard', 'loans', 'customers'];

function NavHarness({ enabled = true, resetKey = 'user-1:owner:' }) {
  const [tab, navigate, direction, reset] = useAppNavigation({
    allowedIds: ALLOWED,
    defaultTab: 'dashboard',
    enabled,
    resetKey,
  });
  return (
    <>
      <div data-testid="state">{`${tab}|${direction}`}</div>
      <button onClick={() => navigate('loans')}>go-loans</button>
      <button onClick={() => navigate('customers')}>go-customers</button>
      <button onClick={() => navigate('dashboard')}>go-dashboard</button>
      <button onClick={() => navigate('secret')}>go-secret</button>
      <button onClick={() => reset('dashboard', { scrollTop: true })}>reset</button>
    </>
  );
}

function DirectionalHarness() {
  const [tab, select, direction] = useDirectionalTabs('collections', ['collections', 'overdue', 'portfolio']);
  return (
    <>
      <div data-testid="directional">{`${tab}|${direction}`}</div>
      <button onClick={() => select('overdue')}>overdue</button>
      <button onClick={() => select('portfolio')}>portfolio</button>
      <button onClick={() => select('collections')}>collections</button>
    </>
  );
}

describe('useAppNavigation', () => {
  beforeEach(() => {
    window.history.replaceState({}, '', '/');
    window.scrollTo = vi.fn();
  });

  it('derives direction from visual navigation order and writes history entries', () => {
    render(<NavHarness />);
    expect(screen.getByTestId('state')).toHaveTextContent('dashboard|1');

    fireEvent.click(screen.getByText('go-loans'));
    expect(screen.getByTestId('state')).toHaveTextContent('loans|1');
    expect(window.history.state.financeproTab).toEqual({ tab: 'loans', seq: expect.any(Number) });

    fireEvent.click(screen.getByText('go-customers'));
    expect(screen.getByTestId('state')).toHaveTextContent('customers|1');

    fireEvent.click(screen.getByText('go-loans'));
    expect(screen.getByTestId('state')).toHaveTextContent('loans|-1');

    fireEvent.click(screen.getByText('go-dashboard'));
    expect(screen.getByTestId('state')).toHaveTextContent('dashboard|-1');

    fireEvent.click(screen.getByText('go-secret'));
    expect(screen.getByTestId('state')).toHaveTextContent('dashboard|-1');
  });

  it('restores a permitted history tab on initial load and handles popstate', () => {
    window.history.replaceState({ financeproTab: { tab: 'customers', seq: 4 } }, '');
    render(<NavHarness />);
    expect(screen.getByTestId('state')).toHaveTextContent('customers|1');

    act(() => {
      window.history.pushState({ financeproTab: { tab: 'loans', seq: 2 } }, '');
      window.dispatchEvent(new PopStateEvent('popstate', { state: window.history.state }));
    });
    expect(screen.getByTestId('state')).toHaveTextContent('loans|-1');

    act(() => {
      window.history.pushState({ financeproTab: { tab: 'secret', seq: 1 } }, '');
      window.dispatchEvent(new PopStateEvent('popstate', { state: window.history.state }));
    });
    expect(screen.getByTestId('state')).toHaveTextContent('dashboard|1');
  });

  it('resets to the new role default when the session/workspace identity changes', () => {
    window.history.replaceState({ financeproTab: { tab: 'customers', seq: 4 } }, '');
    const { rerender } = render(<NavHarness resetKey="user-1:owner:1" />);
    expect(screen.getByTestId('state')).toHaveTextContent('customers|1');

    rerender(<NavHarness resetKey="user-2:owner:1" />);
    expect(screen.getByTestId('state')).toHaveTextContent('dashboard|1');
    expect(window.history.state.financeproTab.tab).toBe('dashboard');

    fireEvent.click(screen.getByText('reset'));
    expect(window.scrollTo).toHaveBeenCalledWith(0, 0);
  });
});

describe('useDirectionalTabs', () => {
  it('flips direction when moving to a lower visual index', () => {
    render(<DirectionalHarness />);
    expect(screen.getByTestId('directional')).toHaveTextContent('collections|1');
    fireEvent.click(screen.getByText('portfolio'));
    expect(screen.getByTestId('directional')).toHaveTextContent('portfolio|1');
    fireEvent.click(screen.getByText('overdue'));
    expect(screen.getByTestId('directional')).toHaveTextContent('overdue|-1');
    fireEvent.click(screen.getByText('overdue'));
    expect(screen.getByTestId('directional')).toHaveTextContent('overdue|-1');
  });
});
