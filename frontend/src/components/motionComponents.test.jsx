import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { Plus } from 'lucide-react';
import MorphMenuButton from '../motion/MorphMenuButton';
import ExpandingActionButton from '../motion/ExpandingActionButton';
import ModalPortal from './ModalPortal';
import { SortableHeader, SegmentedControl, AnimatedMoney } from './ui';

describe('motion UI primitives', () => {
  it('keeps the morphing menu button accessible and controlled', () => {
    const onClick = vi.fn();
    const { rerender } = render(
      <MorphMenuButton
        open={false}
        onClick={onClick}
        controlsId="app-sidebar"
        label="Open menu"
        openLabel="Close menu"
      />
    );
    const btn = screen.getByRole('button', { name: 'Open menu' });
    expect(btn).toHaveAttribute('aria-expanded', 'false');
    expect(btn).toHaveAttribute('aria-controls', 'app-sidebar');
    fireEvent.click(btn);
    expect(onClick).toHaveBeenCalledTimes(1);

    rerender(
      <MorphMenuButton
        open
        onClick={onClick}
        controlsId="app-sidebar"
        label="Open menu"
        openLabel="Close menu"
      />
    );
    expect(screen.getByRole('button', { name: 'Close menu' })).toHaveAttribute('aria-expanded', 'true');
  });

  it('renders the expanding action with a stable label and disabled state', () => {
    const onClick = vi.fn();
    const { rerender } = render(
      <ExpandingActionButton icon={Plus} label="Create Organization" onClick={onClick} />
    );
    const btn = screen.getByRole('button', { name: 'Create Organization' });
    fireEvent.click(btn);
    expect(onClick).toHaveBeenCalledTimes(1);

    rerender(
      <ExpandingActionButton icon={Plus} label="Create Organization" onClick={onClick} disabled />
    );
    fireEvent.click(screen.getByRole('button', { name: 'Create Organization' }));
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('exposes sortable table headers with aria-sort', () => {
    const onSort = vi.fn();
    const { rerender } = render(
      <table><thead><tr>
        <SortableHeader label="Amount" column="amount" sort={{ key: null, dir: 'asc' }} onSort={onSort} alignRight />
      </tr></thead></table>
    );
    const th = screen.getByRole('columnheader');
    expect(th).toHaveAttribute('aria-sort', 'none');
    fireEvent.click(screen.getByRole('button', { name: /Amount/ }));
    expect(onSort).toHaveBeenCalledWith('amount');

    rerender(
      <table><thead><tr>
        <SortableHeader label="Amount" column="amount" sort={{ key: 'amount', dir: 'desc' }} onSort={onSort} alignRight />
      </tr></thead></table>
    );
    expect(screen.getByRole('columnheader')).toHaveAttribute('aria-sort', 'descending');
  });

  it('segmented control keeps pressed state and reports changes', () => {
    const onChange = vi.fn();
    render(
      <SegmentedControl
        options={[
          { value: 'all', label: 'All' },
          { value: 'active', label: 'Active' },
        ]}
        value="all"
        onChange={onChange}
        ariaLabel="Filter loans"
      />
    );
    expect(screen.getByRole('group', { name: 'Filter loans' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'All' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Active' })).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(screen.getByRole('button', { name: 'Active' }));
    expect(onChange).toHaveBeenCalledWith('active');
  });

  it('portals modal content to document.body and formats animated money accessibly', () => {
    const { container } = render(
      <div>
        <ModalPortal><div role="dialog">Portaled dialog</div></ModalPortal>
        <AnimatedMoney amount={1500} tone="received" decimals />
      </div>
    );
    expect(container.querySelector('[role="dialog"]')).toBeNull();
    expect(document.body.querySelector('[role="dialog"]')).toHaveTextContent('Portaled dialog');
    expect(screen.getByLabelText('₹1,500.00')).toBeInTheDocument();
  });
});
