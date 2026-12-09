import type { NextFunction, Request, Response } from 'express';
import { Errors } from '../domain/errors/AppError.js';
import type { AdminRole } from './auth.mw.js';

export function requireAdminRole(...allowedRoles: AdminRole[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.auth || req.auth.actorType !== 'ADMIN' || !req.auth.adminRole) {
      next(Errors.unauthorized('Admin authentication required'));
      return;
    }
    if (req.auth.adminRole === 'ADMIN_SUPER' || allowedRoles.includes(req.auth.adminRole)) {
      next();
      return;
    }
    next(Errors.forbidden(`Required admin role: ${allowedRoles.join(' or ')}`));
  };
}

export function assertFourEyes(proposerAdminId: string, approverAdminId: string): void {
  if (proposerAdminId === approverAdminId) {
    throw Errors.fourEyesViolation();
  }
}

export function assertSegregationOfDuties(issuedByAdminId: string | undefined, reviewerAdminId: string): void {
  if (issuedByAdminId && issuedByAdminId === reviewerAdminId) {
    throw Errors.segregationViolation();
  }
}
