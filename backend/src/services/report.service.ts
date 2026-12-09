import { Errors } from '../domain/errors/AppError.js';
import { ChatThreadModel } from '../repositories/models/chat.models.js';
import { UserModel } from '../repositories/models/identity.models.js';
import { ListingModel } from '../repositories/models/listing.models.js';
import {
  AppealModel,
  EnforcementProposalModel,
  ModerationCaseModel,
  ReportModel,
  StrikeModel,
} from '../repositories/models/moderation.models.js';
import { withTransaction } from '../repositories/transaction.js';

export class ReportAndAppealService {
  public async submitReport(input: {
    reporterId: string;
    targetType: 'LISTING' | 'USER' | 'CHAT';
    targetId: string;
    reasonCode: string;
    note?: string;
  }) {
    let subjectUserId = input.targetId;
    if (input.targetType === 'LISTING') {
      const listing = await ListingModel.findById(input.targetId).lean();
      if (!listing) throw Errors.notFound('Listing not found');
      subjectUserId = String(listing.seller_id);
    } else if (input.targetType === 'CHAT') {
      const thread = await ChatThreadModel.findById(input.targetId).lean();
      if (!thread) throw Errors.notFound('Chat thread not found');
      const isBuyer = String(thread.buyer_id) === input.reporterId;
      const isSeller = String(thread.seller_id) === input.reporterId;
      if (!isBuyer && !isSeller) throw Errors.forbidden();
      subjectUserId = String(isBuyer ? thread.seller_id : thread.buyer_id);
    } else {
      const target = await UserModel.findById(input.targetId).select('_id').lean();
      if (!target) throw Errors.notFound('User not found');
    }

    if (subjectUserId === input.reporterId) {
      throw Errors.validation('Cannot report yourself');
    }

    return withTransaction(async (session) => {
      const existing = await ReportModel.findOne({
        reporter_id: input.reporterId,
        target_type: input.targetType,
        target_id: input.targetId,
      })
        .session(session)
        .lean();
      if (existing) {
        throw Errors.conflict('You have already reported this target');
      }

      let modCase = await ModerationCaseModel.findOne({ subject_user_id: subjectUserId, is_open: true }).session(session);
      const now = new Date();
      if (!modCase) {
        const [created] = await ModerationCaseModel.create(
          [
            {
              subject_user_id: subjectUserId,
              sub_items: [{ target_type: input.targetType, target_id: input.targetId, report_count: 1 }],
              priority: 'MEDIUM',
              priority_rank: 2,
              status: 'OPEN',
              is_open: true,
              report_count: 1,
              sla_deadline_at: new Date(now.getTime() + 24 * 3600 * 1000),
            },
          ],
          { session },
        );
        modCase = created;
      } else {
        modCase.report_count += 1;
        if (modCase.report_count >= 3) {
          modCase.priority = 'HIGH';
          modCase.priority_rank = 1;
        }
        await modCase.save({ session });
      }

      const [report] = await ReportModel.create(
        [
          {
            case_id: modCase._id,
            reporter_id: input.reporterId,
            subject_user_id: subjectUserId,
            target_type: input.targetType,
            target_id: input.targetId,
            reason_code: input.reasonCode,
            note: input.note ?? null,
          },
        ],
        { session },
      );

      return { report, caseId: String(modCase._id) };
    });
  }

  public async listMyAppeals(userId: string) {
    return AppealModel.find({ user_id: userId }).sort({ filed_at: -1 }).lean();
  }

  public async submitAppeal(input: {
    userId: string;
    enforcementType: 'SUSPENSION' | 'PERMANENT_BAN' | 'LISTING_REMOVAL' | 'FEE_INVOICE';
    enforcementId: string;
    statement: string;
    evidenceKeys?: string[];
  }) {
    // Record who issued the enforcement so Segregation-of-Duties can actually be enforced at decision time.
    let issuedBy: string | null = null;
    const strike = await StrikeModel.findById(input.enforcementId).select('issued_by_admin_id user_id').lean();
    if (strike) {
      if (String(strike.user_id) !== input.userId) throw Errors.forbidden();
      issuedBy = String(strike.issued_by_admin_id);
    } else {
      const proposal = await EnforcementProposalModel.findById(input.enforcementId)
        .select('proposer_id target_user_id')
        .lean();
      if (proposal) {
        if (String(proposal.target_user_id) !== input.userId) throw Errors.forbidden();
        issuedBy = String(proposal.proposer_id);
      }
    }

    const appeal = await AppealModel.create({
      user_id: input.userId,
      enforcement_type: input.enforcementType,
      enforcement_id: input.enforcementId,
      issued_by_admin_id: issuedBy,
      statement: input.statement,
      evidence_keys: (input.evidenceKeys ?? []).slice(0, 3),
      status: 'OPEN',
      filed_at: new Date(),
    });
    return appeal;
  }
}

export const reportAndAppealService = new ReportAndAppealService();
