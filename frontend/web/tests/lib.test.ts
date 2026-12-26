import { describe, expect, it } from 'vitest';
import { ApiClientError } from '@/lib/apiClient';
import { mapApiError } from '@/lib/errors';
import { categoryLabel, conditionLabel, formatBDT } from '@/lib/format';

function makeApiError(code: string, message = 'Error', status = 400, retryable = false) {
  return new ApiClientError(status, {
    code,
    message,
    requestId: 'req-test-123',
    retryable,
  });
}

describe('format helpers', () => {
  it('formats BDT amounts with taka symbol and rounds decimals', () => {
    expect(formatBDT(0)).toBe('৳0');
    expect(formatBDT(25000)).toBe('৳25,000');
    expect(formatBDT(1234.6)).toBe('৳1,235');
    expect(formatBDT(Number.NaN)).toBe('৳0');
  });

  it('maps condition values to human-readable labels with fallback', () => {
    expect(conditionLabel('BRAND_NEW')).toBe('Brand New');
    expect(conditionLabel('LIKE_NEW')).toBe('Like New');
    expect(conditionLabel('GOOD')).toBe('Good');
    expect(conditionLabel('FAIR')).toBe('Fair');
    expect(conditionLabel('UNKNOWN')).toBe('UNKNOWN');
  });

  it('maps category values to human-readable labels with fallback', () => {
    expect(categoryLabel('SMARTPHONES')).toBe('Smartphones');
    expect(categoryLabel('LAPTOPS')).toBe('Laptops');
    expect(categoryLabel('ELECTRONICS')).toBe('Electronics');
    expect(categoryLabel('OTHER')).toBe('OTHER');
  });
});

describe('mapApiError', () => {
  it('maps UNAUTHORIZED to LOGIN action', () => {
    const mapped = mapApiError(makeApiError('UNAUTHORIZED', 'No session', 401));
    expect(mapped.action).toBe('LOGIN');
    expect(mapped.title).toBe('Sign in required');
    expect(mapped.requestId).toBe('req-test-123');
  });

  it('maps KYC_REQUIRED to VERIFY_KYC action', () => {
    const mapped = mapApiError(makeApiError('KYC_REQUIRED', 'Verify NID', 403));
    expect(mapped.action).toBe('VERIFY_KYC');
    expect(mapped.title).toBe('NID verification required');
  });

  it('maps LISTING_LIMIT_REACHED to NONE action', () => {
    const mapped = mapApiError(makeApiError('LISTING_LIMIT_REACHED', 'Too many ads', 409));
    expect(mapped.action).toBe('NONE');
    expect(mapped.title).toBe('Ad limit reached');
  });

  it('maps NID_ALREADY_REGISTERED to VERIFY_KYC action', () => {
    const mapped = mapApiError(makeApiError('NID_ALREADY_REGISTERED', 'Duplicate NID', 409));
    expect(mapped.action).toBe('VERIFY_KYC');
    expect(mapped.title).toBe('NID already registered');
  });

  it('maps generic non-API errors to RETRY action', () => {
    const mapped = mapApiError(new Error('Network down'));
    expect(mapped.action).toBe('RETRY');
    expect(mapped.title).toBe('Something went wrong');
    expect(mapped.message).toBe('Network down');
  });

  it('maps unknown API error codes using retryable flag', () => {
    expect(mapApiError(makeApiError('SOMETHING_NEW', 'Try later', 503, true)).action).toBe('RETRY');
    expect(mapApiError(makeApiError('SOMETHING_NEW', 'Bad request', 400, false)).action).toBe('NONE');
  });
});
