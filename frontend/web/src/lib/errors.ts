import { ApiClientError } from './apiClient';

export type ErrorAction = 'LOGIN' | 'VERIFY_KYC' | 'APPEAL' | 'REFRESH' | 'RETRY' | 'NONE';

export interface MappedError {
  title: string;
  message: string;
  action: ErrorAction;
  requestId?: string;
}

export function mapApiError(err: unknown): MappedError {
  if (!(err instanceof ApiClientError)) {
    return {
      title: 'Something went wrong',
      message: err instanceof Error ? err.message : 'Unexpected error. Please try again.',
      action: 'RETRY',
    };
  }

  const { code, message, requestId } = err.payload;
  switch (code) {
    case 'UNAUTHORIZED':
    case 'SESSION_REVOKED':
      return { title: 'Sign in required', message: 'Your session expired. Please sign in again.', action: 'LOGIN', requestId };
    case 'KYC_REQUIRED':
      return { title: 'NID verification required', message: 'Verify your NID to post ads and chat.', action: 'VERIFY_KYC', requestId };
    case 'USER_SUSPENDED':
      return { title: 'Account suspended', message: message || 'Your account is temporarily suspended.', action: 'APPEAL', requestId };
    case 'USER_BANNED':
      return { title: 'Account banned', message: message || 'Your account has been permanently banned.', action: 'APPEAL', requestId };
    case 'UNSUPPORTED_APP_VERSION':
      return { title: 'Update required', message: 'Please refresh the page to load the latest version.', action: 'REFRESH', requestId };
    case 'RATE_LIMIT_EXCEEDED':
      return { title: 'Too many requests', message: 'Please wait a moment and try again.', action: 'RETRY', requestId };
    case 'VALIDATION_ERROR':
      return { title: 'Please check your input', message: message || 'Some fields are invalid.', action: 'NONE', requestId };
    case 'LISTING_LIMIT_REACHED':
      return { title: 'Ad limit reached', message: 'You can have up to 5 active listings at a time.', action: 'NONE', requestId };
    case 'IMEI_BLOCKED_STOLEN':
      return { title: 'IMEI blocked', message: 'This device IMEI is reported as stolen and cannot be listed.', action: 'NONE', requestId };
    case 'NID_BANNED':
      return { title: 'NID blocked', message: 'This NID is permanently blocked on Becha-Kena.', action: 'NONE', requestId };
    case 'NID_ALREADY_REGISTERED':
      return { title: 'NID already registered', message: 'This NID is linked to another account. You can submit an ownership dispute.', action: 'VERIFY_KYC', requestId };
    default:
      return { title: 'Request failed', message: message || 'Please try again.', action: err.payload.retryable ? 'RETRY' : 'NONE', requestId };
  }
}

