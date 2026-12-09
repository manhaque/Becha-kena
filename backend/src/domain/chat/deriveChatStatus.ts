export type EffectiveChatStatus =
  | 'LOCKED_MODERATION'
  | 'BLOCKED'
  | 'READ_ONLY_LISTING_CLOSED'
  | 'ACTIVE';

export function deriveChatStatus(lockFlags: string[]): EffectiveChatStatus {
  if (lockFlags.includes('PARTY_RESTRICTED')) {
    return 'LOCKED_MODERATION';
  }
  if (lockFlags.includes('BLOCKED_BY_BUYER') || lockFlags.includes('BLOCKED_BY_SELLER')) {
    return 'BLOCKED';
  }
  if (lockFlags.some((f) => f.startsWith('LISTING_CLOSED'))) {
    return 'READ_ONLY_LISTING_CLOSED';
  }
  return 'ACTIVE';
}
