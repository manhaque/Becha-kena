import type { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';
import { AppError, Errors } from '../domain/errors/AppError.js';

interface MongoDuplicateError extends Error {
  code?: number;
  keyPattern?: Record<string, unknown>;
  keyValue?: Record<string, unknown>;
}

function mapMongoDuplicateError(err: MongoDuplicateError): AppError {
  const msg = err.message ?? '';
  const patternKeys = Object.keys(err.keyPattern ?? {});

  if (msg.includes('phone_hmac') || patternKeys.includes('phone_hmac')) {
    return Errors.conflict('Phone number is already registered');
  }
  if (msg.includes('nid_hmac') || patternKeys.includes('nid_hmac')) {
    if (msg.includes('nid_disputes') || msg.includes('is_open')) {
      return Errors.duplicateActiveDispute();
    }
    return Errors.nidAlreadyRegistered();
  }
  if (msg.includes('imei_hash') || patternKeys.includes('imei_hash')) {
    return Errors.conflict('This IMEI is already active on another listing');
  }
  if (msg.includes('gateway_tx_id') || patternKeys.includes('gateway_tx_id')) {
    return Errors.conflict('Duplicate payment gateway transaction');
  }
  return Errors.conflict('Duplicate resource conflict');
}

export function errorMiddleware(err: unknown, req: Request, res: Response, _next: NextFunction): void {
  const requestId = req.requestId ?? 'unknown';

  if (err instanceof ZodError) {
    const appErr = Errors.validation('Validation failed', err.flatten().fieldErrors);
    res.status(appErr.statusCode).json({
      error: {
        code: appErr.code,
        message: appErr.message,
        details: appErr.details,
        requestId,
        retryable: appErr.retryable,
      },
    });
    return;
  }

  if (err && typeof err === 'object' && 'code' in err && (err as MongoDuplicateError).code === 11000) {
    const mapped = mapMongoDuplicateError(err as MongoDuplicateError);
    res.status(mapped.statusCode).json({
      error: {
        code: mapped.code,
        message: mapped.message,
        details: mapped.details,
        requestId,
        retryable: mapped.retryable,
      },
    });
    return;
  }

  if (err && typeof err === 'object' && 'code' in err && (err as { code?: string }).code === 'LIMIT_FILE_SIZE') {
    const appErr = Errors.payloadTooLarge('Uploaded file exceeds maximum allowed size');
    res.status(appErr.statusCode).json({
      error: {
        code: appErr.code,
        message: appErr.message,
        requestId,
        retryable: false,
      },
    });
    return;
  }

  const named = err as { name?: string; type?: string; code?: string; status?: number } | null;
  if (named && typeof named === 'object') {
    let mapped: AppError | null = null;
    if (named.name === 'CastError') mapped = Errors.validation('Malformed identifier or value');
    else if (named.type === 'entity.parse.failed') mapped = Errors.validation('Malformed JSON body');
    else if (named.type === 'entity.too.large') mapped = Errors.payloadTooLarge();
    else if (named.name === 'MulterError' && named.code !== 'LIMIT_FILE_SIZE')
      mapped = Errors.validation('Invalid file upload (too many files or unexpected field)');
    if (mapped) {
      res.status(mapped.statusCode).json({
        error: { code: mapped.code, message: mapped.message, requestId, retryable: false },
      });
      return;
    }
  }

  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      error: {
        code: err.code,
        message: err.message,
        ...(err.details !== undefined ? { details: err.details } : {}),
        requestId,
        retryable: err.retryable,
      },
    });
    return;
  }

  req.log?.error({ err }, 'Unhandled internal server error');
  res.status(500).json({
    error: {
      code: 'INTERNAL_ERROR',
      message: 'An unexpected internal error occurred',
      requestId,
      retryable: true,
    },
  });
}
