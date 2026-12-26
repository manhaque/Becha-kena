import type { CategoryValue, ConditionValue } from '@/lib/constants';

export type UserStatus =
  | 'UNVERIFIED'
  | 'KYC_PENDING_MANUAL'
  | 'VERIFIED'
  | 'SUSPENDED'
  | 'BANNED'
  | 'DELETED';

export interface UserProfile {
  _id: string;
  phone_number: string;
  display_name: string;
  verified_first_name: string | null;
  status: UserStatus;
  active_slot_count: number;
  default_city: string | null;
  default_area: string | null;
  suspended_until: string | null;
  suspension_reason: string | null;
  created_at: string;
}

export interface PublicUserProfile {
  display_name: string;
  verified_first_name: string | null;
  is_verified: boolean;
  member_since: string;
  active_listings_count: number;
}

export interface NotificationItem {
  _id: string;
  type: string;
  title: string;
  body: string;
  deep_link: string | null;
  read_at: string | null;
  created_at: string;
}

export interface PendingSaleConfirmation {
  _id: string;
  status: 'PROMPTED';
  prompted_at: string;
  listing: {
    _id: string;
    title: string;
    price_bdt: number;
    thumb_url: string;
  } | null;
  seller: {
    _id: string;
    display_name: string;
  } | null;
}

export interface LocationItem {
  _id: string;
  city: string;
  area: string;
  active: boolean;
}

export interface ListingPhoto {
  url: string;
  thumb_url: string;
  r2_key: string;
  phash: string;
}

export type ListingStatus =
  | 'DRAFT'
  | 'PENDING_CHECK'
  | 'REJECTED'
  | 'FLAGGED_REVIEW'
  | 'ACTIVE'
  | 'SOLD'
  | 'EXPIRED'
  | 'DELETED_BY_SELLER'
  | 'REMOVED_BY_ADMIN'
  | 'HIDDEN_SUSPENSION';

export interface ListingItem {
  _id: string;
  seller_id:
    | string
    | {
        _id: string;
        display_name: string;
        verified_first_name?: string | null;
        status?: UserStatus;
        verified_at?: string | null;
      };
  category: CategoryValue;
  title: string;
  description: string;
  price_bdt: number;
  negotiable: boolean;
  condition: ConditionValue;
  specs: Record<string, unknown>;
  city: string;
  area: string;
  photos: ListingPhoto[];
  status: ListingStatus;
  reject_reason?: string | null;
  has_chats?: boolean;
  sold_at?: string | null;
  published_at?: string | null;
  expires_at?: string | null;
  created_at: string;
}

export type EffectiveChatStatus =
  | 'LOCKED_MODERATION'
  | 'BLOCKED'
  | 'READ_ONLY_LISTING_CLOSED'
  | 'ACTIVE';

export interface ChatThread {
  _id: string;
  listing_id: string;
  buyer_id: string;
  seller_id: string;
  lock_flags: string[];
  effectiveStatus: EffectiveChatStatus;
  listing_snapshot: {
    title: string;
    price_bdt: number;
    thumb_url: string;
    condition: string;
  };
  two_sided: boolean;
  last_message_seq: number;
  last_message_at: string;
  created_at: string;
}

export interface SellerInvoice {
  _id: string;
  invoice_number: string;
  listing_id: string;
  base_bdt: number;
  vat_bdt: number;
  total_bdt: number;
  status: 'PENDING' | 'PAID' | 'VOIDED' | 'OVERDUE';
  sale_source: 'SELLER' | 'BUYER_CONFIRMED';
  gateway_provider: 'SSLCOMMERZ' | 'BKASH' | 'CREDIT' | null;
  due_at: string;
  paid_at: string | null;
  dispute: {
    status: 'NONE' | 'OPEN' | 'WAIVED' | 'UPHELD';
    opened_at: string | null;
    until: string | null;
  };
}

export interface KycSubmissionSummary {
  _id: string;
  submission_type: 'NEW' | 'RESUBMIT' | 'STEP_UP' | 'MIGRATION' | 'DISPUTE';
  verification_method: 'PORICHOY' | 'MANUAL_FALLBACK';
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'RECAPTURE_REQUESTED' | 'ESCALATED' | 'CANCELLED';
  nid_last4: string | null;
  reject_reason: string | null;
  decision_at: string | null;
  created_at: string;
}
