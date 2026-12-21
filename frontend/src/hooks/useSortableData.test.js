import { describe, it, expect } from 'vitest';
import { nextSort, sortRows } from './useSortableData';

const accessors = {
  name: (r) => r.name,
  amount: (r) => r.amount,
  note: (r) => r.note,
};

describe('useSortableData helpers', () => {
  it('toggles existing columns and applies the requested first direction', () => {
    expect(nextSort({ key: null, dir: 'asc' }, 'amount', 'desc')).toEqual({ key: 'amount', dir: 'desc' });
    expect(nextSort({ key: 'amount', dir: 'desc' }, 'amount', 'desc')).toEqual({ key: 'amount', dir: 'asc' });
    expect(nextSort({ key: 'amount', dir: 'asc' }, 'name', 'asc')).toEqual({ key: 'name', dir: 'asc' });
  });

  it('returns the original array identity without a sort key', () => {
    const rows = [{ id: 1 }, { id: 2 }];
    expect(sortRows(rows, { key: null, dir: 'asc' }, accessors)).toBe(rows);
  });

  it('sorts numbers numerically and strings with numeric awareness', () => {
    const rows = [
      { id: 1, amount: 1000, name: 'Customer 10' },
      { id: 2, amount: 250, name: 'Customer 2' },
      { id: 3, amount: '120', name: 'customer 1' },
    ];
    expect(sortRows(rows, { key: 'amount', dir: 'asc' }, accessors).map((r) => r.id)).toEqual([3, 2, 1]);
    expect(sortRows(rows, { key: 'amount', dir: 'desc' }, accessors).map((r) => r.id)).toEqual([1, 2, 3]);
    expect(sortRows(rows, { key: 'name', dir: 'asc' }, accessors).map((r) => r.id)).toEqual([3, 2, 1]);
  });

  it('always places null/undefined values last and preserves ties in both directions', () => {
    const rows = [
      { id: 1, amount: 50, name: 'B' },
      { id: 2, amount: null, name: 'A' },
      { id: 3, amount: 50, name: 'A' },
      { id: 4, amount: undefined, name: 'C' },
    ];
    expect(sortRows(rows, { key: 'amount', dir: 'asc' }, accessors).map((r) => r.id)).toEqual([1, 3, 2, 4]);
    expect(sortRows(rows, { key: 'amount', dir: 'desc' }, accessors).map((r) => r.id)).toEqual([1, 3, 2, 4]);
    expect(sortRows(rows, { key: 'name', dir: 'desc' }, accessors).map((r) => r.id)).toEqual([4, 1, 2, 3]);
  });
});
