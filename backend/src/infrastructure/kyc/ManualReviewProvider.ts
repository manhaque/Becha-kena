import type { IKycSubmission } from '../../repositories/models/kyc.models.js';

export interface IKycProvider {
  readonly providerName: string;
  submitForReview(submission: IKycSubmission): Promise<{ queued: true; queue: 'MANUAL_KYC_REVIEW' }>;
}

/**
 * Becha-Kena strictly uses 100% Manual KYC review (no Porichoy / EC e-KYC APIs).
 */
export class ManualReviewProvider implements IKycProvider {
  public readonly providerName = 'MANUAL_REVIEW';

  public async submitForReview(_submission: IKycSubmission): Promise<{ queued: true; queue: 'MANUAL_KYC_REVIEW' }> {
    return { queued: true, queue: 'MANUAL_KYC_REVIEW' };
  }
}

export const manualKycProvider = new ManualReviewProvider();
