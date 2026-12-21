import { describe, it, expect } from 'vitest';
import { formatUndoError, toUndoError } from './undoErrors';

describe('undo error messages', () => {
  it('localizes definitive restore failures in English and Tamil', () => {
    expect(formatUndoError('en', { status: 410, data: { code: 'UNDO_EXPIRED' } })).toMatch(/expired/i);
    expect(formatUndoError('ta', { status: 410, data: { code: 'UNDO_EXPIRED' } })).toContain('காலம்');
    expect(formatUndoError('en', { status: 409, data: { code: 'RESTORE_CONFLICT' } })).toMatch(/newer record/i);
    expect(formatUndoError('en', { status: 404, data: { code: 'UNDO_NOT_FOUND' } })).toMatch(/no longer available/i);
    expect(formatUndoError('en', { status: 403, data: { code: 'UNDO_FORBIDDEN' } })).toMatch(/Only the user/i);
    expect(formatUndoError('en', { status: 409, data: { code: 'RESTORE_DEPENDENCY_MISSING' } })).toMatch(/Related data/i);
  });

  it('preserves status and server code on the wrapped error for retry handling', () => {
    const wrapped = toUndoError('en', { status: 409, data: { code: 'RESTORE_CONFLICT' }, message: 'raw' });
    expect(wrapped).toBeInstanceOf(Error);
    expect(wrapped.status).toBe(409);
    expect(wrapped.data).toEqual({ code: 'RESTORE_CONFLICT' });
    expect(wrapped.message).toMatch(/newer record/i);
  });

  it('falls back to the server or generic message for unknown errors', () => {
    expect(formatUndoError('en', { status: 500, message: 'Database unavailable' })).toBe('Database unavailable');
    expect(formatUndoError('ta', { status: 500 })).toContain('மீட்டெடுக்க');
  });
});
