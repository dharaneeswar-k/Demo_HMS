import { describe, expect, it } from 'vitest';
import { fieldErrors, normalizeApiError } from './apiError.js';

describe('normalizeApiError', () => {
  it('reads the backend error body', () => {
    const e = normalizeApiError({
      status: 400,
      data: { error: { code: 'VALIDATION_FAILED', message: 'Please correct the marked fields.', details: [{ field: 'phone', message: 'Enter a 10-digit Indian mobile number' }], requestId: 'abc-123' } },
    });
    expect(e).toEqual({ status: 400, code: 'VALIDATION_FAILED', message: 'Please correct the marked fields.', details: [{ field: 'phone', message: 'Enter a 10-digit Indian mobile number' }], requestId: 'abc-123' });
    expect(fieldErrors(e)).toEqual({ phone: 'Enter a 10-digit Indian mobile number' });
  });

  it('maps network faults to plain words', () => {
    expect(normalizeApiError({ status: 'FETCH_ERROR', error: 'TypeError' }).message).toMatch(/Cannot reach the server/);
    expect(normalizeApiError({ status: 'TIMEOUT_ERROR' }).code).toBe('TIMEOUT_ERROR');
  });

  it('copes with replies that are not our format', () => {
    expect(normalizeApiError({ status: 502, data: '<html>Bad gateway</html>' })).toMatchObject({ status: 502, code: 'UNKNOWN' });
    expect(normalizeApiError(undefined).code).toBe('UNKNOWN');
  });
});
