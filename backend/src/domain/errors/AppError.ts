export type ErrorCode =
  | 'VALIDATION_ERROR'
  | 'UNSUPPORTED_MEDIA_TYPE'
  | 'PAYLOAD_TOO_LARGE'
  | 'INVALID_OTP'
  | 'OTP_EXPIRED'
  | 'UNAUTHORIZED'
  | 'SESSION_REVOKED'
  | 'STEP_UP_REQUIRED'
  | 'FORBIDDEN'
  | 'KYC_REQUIRED'
  | 'USER_SUSPENDED'
  | 'USER_BANNED'
  | 'NOT_FOUND'
  | 'CONFLICT'
  | 'IDEMPOTENCY_CONFLICT'
  | 'LISTING_LIMIT_REACHED'
  | 'IMEI_BLOCKED_STOLEN'
  | 'NID_BANNED'
  | 'NID_ALREADY_REGISTERED'
  | 'DUPLICATE_ACTIVE_DISPUTE'
  | 'FOUR_EYES_VIOLATION'
  | 'SEGREGATION_VIOLATION'
  | 'INVALID_STATE_TRANSITION'
  | 'UNSUPPORTED_APP_VERSION'
  | 'RATE_LIMIT_EXCEEDED'
  | 'GATEWAY_UNAVAILABLE'
  | 'INTERNAL_ERROR'
  | 'SERVICE_UNAVAILABLE';

export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: ErrorCode;
  public readonly details?: unknown;
  public readonly retryable: boolean;

  constructor(
    statusCode: number,
    code: ErrorCode,
    message: string,
    options?: { details?: unknown; retryable?: boolean },
  ) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = options?.details;
    this.retryable = options?.retryable ?? statusCode >= 500;
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

export const Errors = {
  validation: (message: string, details?: unknown) =>
    new AppError(400, 'VALIDATION_ERROR', message, { details, retryable: false }),
  unsupportedMediaType: (message = 'Unsupported media type') =>
    new AppError(415, 'UNSUPPORTED_MEDIA_TYPE', message, { retryable: false }),
  payloadTooLarge: (message = 'Payload too large') =>
    new AppError(413, 'PAYLOAD_TOO_LARGE', message, { retryable: false }),
  invalidOtp: (message = 'Invalid OTP code', details?: unknown) =>
    new AppError(400, 'INVALID_OTP', message, { details, retryable: false }),
  otpExpired: (message = 'OTP code has expired') =>
    new AppError(400, 'OTP_EXPIRED', message, { retryable: false }),
  unauthorized: (message = 'Authentication required') =>
    new AppError(401, 'UNAUTHORIZED', message, { retryable: false }),
  sessionRevoked: (message = 'Session has been revoked or expired') =>
    new AppError(401, 'SESSION_REVOKED', message, { retryable: false }),
  stepUpRequired: (message = 'Step-up verification required for this action') =>
    new AppError(401, 'STEP_UP_REQUIRED', message, { retryable: false }),
  forbidden: (message = 'You do not have permission to perform this action') =>
    new AppError(403, 'FORBIDDEN', message, { retryable: false }),
  kycRequired: (message = 'Manual KYC verification is required') =>
    new AppError(403, 'KYC_REQUIRED', message, { retryable: false }),
  userSuspended: (message = 'Account is currently suspended', details?: unknown) =>
    new AppError(403, 'USER_SUSPENDED', message, { details, retryable: false }),
  userBanned: (message = 'Account is permanently banned', details?: unknown) =>
    new AppError(403, 'USER_BANNED', message, { details, retryable: false }),
  notFound: (message = 'Resource not found') =>
    new AppError(404, 'NOT_FOUND', message, { retryable: false }),
  conflict: (message: string, details?: unknown) =>
    new AppError(409, 'CONFLICT', message, { details, retryable: false }),
  idempotencyConflict: (message = 'Idempotency-Key reused with a different payload') =>
    new AppError(409, 'IDEMPOTENCY_CONFLICT', message, { retryable: false }),
  listingLimitReached: (message = 'Active listing limit (5) reached') =>
    new AppError(409, 'LISTING_LIMIT_REACHED', message, { retryable: false }),
  imeiBlockedStolen: (message = 'IMEI is flagged as stolen and cannot be listed') =>
    new AppError(409, 'IMEI_BLOCKED_STOLEN', message, { retryable: false }),
  nidBanned: (message = 'This NID is permanently banned') =>
    new AppError(403, 'NID_BANNED', message, { retryable: false }),
  nidAlreadyRegistered: (message = 'This NID is already registered to another account') =>
    new AppError(409, 'NID_ALREADY_REGISTERED', message, { retryable: false }),
  duplicateActiveDispute: (message = 'An active NID dispute already exists for this NID') =>
    new AppError(409, 'DUPLICATE_ACTIVE_DISPUTE', message, { retryable: false }),
  fourEyesViolation: (message = 'Proposer and approver must be two distinct admins') =>
    new AppError(409, 'FOUR_EYES_VIOLATION', message, { retryable: false }),
  segregationViolation: (message = 'Original issuer cannot review this appeal') =>
    new AppError(409, 'SEGREGATION_VIOLATION', message, { retryable: false }),
  invalidStateTransition: (message: string, details?: unknown) =>
    new AppError(409, 'INVALID_STATE_TRANSITION', message, { details, retryable: false }),
  unsupportedAppVersion: (message = 'App version is no longer supported; please update') =>
    new AppError(426, 'UNSUPPORTED_APP_VERSION', message, { retryable: false }),
  rateLimitExceeded: (message = 'Too many requests, please try again later', details?: unknown) =>
    new AppError(429, 'RATE_LIMIT_EXCEEDED', message, { details, retryable: true }),
  gatewayUnavailable: (message = 'Upstream gateway is temporarily unavailable') =>
    new AppError(502, 'GATEWAY_UNAVAILABLE', message, { retryable: true }),
  serviceUnavailable: (message = 'Service temporarily unavailable') =>
    new AppError(503, 'SERVICE_UNAVAILABLE', message, { retryable: true }),
};
