import { Errors } from '../errors/AppError.js';
import type { ListingStatus } from '../../repositories/models/listing.models.js';

const ALLOWED_TRANSITIONS: Record<ListingStatus, ListingStatus[]> = {
  DRAFT: ['PENDING_CHECK', 'DELETED_BY_SELLER'],
  PENDING_CHECK: ['ACTIVE', 'REJECTED', 'FLAGGED_REVIEW', 'DELETED_BY_SELLER', 'REMOVED_BY_ADMIN'],
  FLAGGED_REVIEW: ['ACTIVE', 'REJECTED', 'REMOVED_BY_ADMIN', 'DELETED_BY_SELLER'],
  REJECTED: ['PENDING_CHECK', 'DELETED_BY_SELLER'],
  ACTIVE: ['SOLD', 'EXPIRED', 'DELETED_BY_SELLER', 'REMOVED_BY_ADMIN', 'HIDDEN_SUSPENSION', 'PENDING_CHECK'],
  SOLD: ['ACTIVE'], // via 24h undo-sold
  EXPIRED: ['ACTIVE', 'DELETED_BY_SELLER'],
  HIDDEN_SUSPENSION: ['ACTIVE', 'REMOVED_BY_ADMIN', 'DELETED_BY_SELLER'],
  DELETED_BY_SELLER: [],
  REMOVED_BY_ADMIN: [],
};

export function assertListingTransition(from: ListingStatus, to: ListingStatus): void {
  const allowed = ALLOWED_TRANSITIONS[from] ?? [];
  if (!allowed.includes(to)) {
    throw Errors.invalidStateTransition(`Cannot transition listing from ${from} to ${to}`, { from, to });
  }
}

export function isSlotHeldStatus(status: ListingStatus): boolean {
  return ['PENDING_CHECK', 'FLAGGED_REVIEW', 'ACTIVE', 'HIDDEN_SUSPENSION'].includes(status);
}
