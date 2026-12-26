import { v4 as uuidv4 } from 'uuid';
import { getRedis } from '../config/redis.js';
import { Errors } from '../domain/errors/AppError.js';
import { OutboxEventModel } from '../repositories/models/audit.models.js';
import { SellerFeeInvoiceModel } from '../repositories/models/billing.models.js';
import { BlockModel, ChatThreadModel } from '../repositories/models/chat.models.js';
import { ConsentModel, DeviceModel, SessionModel, UserModel } from '../repositories/models/identity.models.js';
import { ListingImeiModel, ListingModel } from '../repositories/models/listing.models.js';
import { withTransaction } from '../repositories/transaction.js';

export class AccountService {
  public async getPublicProfile(userId: string) {
    const user = await UserModel.findById(userId)
      .select('display_name verified_first_name status created_at active_slot_count')
      .lean();
    if (!user || user.status === 'DELETED') {
      throw Errors.notFound('User not found');
    }
    const activeCount = await ListingModel.countDocuments({
      seller_id: user._id,
      status: 'ACTIVE',
      expires_at: { $gt: new Date() },
    });
    return {
      display_name: user.display_name,
      verified_first_name: user.verified_first_name,
      is_verified: user.status === 'VERIFIED',
      member_since: user.created_at,
      active_listings_count: activeCount,
    };
  }

  public async getMe(userId: string) {
    const user = await UserModel.findById(userId)
      .select(
        'phone_number display_name verified_first_name status active_slot_count default_city default_area suspended_until suspension_reason created_at',
      )
      .lean();
    if (!user) throw Errors.notFound('User not found');
    return user;
  }

  public async updateMe(userId: string, patch: { display_name?: string; default_city?: string; default_area?: string }) {
    const updated = await UserModel.findByIdAndUpdate(
      userId,
      { $set: patch },
      { new: true, runValidators: true },
    )
      .select('display_name default_city default_area')
      .lean();
    if (!updated) throw Errors.notFound('User not found');
    return updated;
  }

  public async registerDevice(
    userId: string,
    input: { fingerprint_hash: string; platform: 'WEB' | 'ANDROID' | 'IOS'; fcm_token?: string },
  ) {
    return DeviceModel.findOneAndUpdate(
      { user_id: userId, fingerprint_hash: input.fingerprint_hash },
      {
        $set: {
          platform: input.platform,
          ...(input.fcm_token !== undefined ? { fcm_token: input.fcm_token } : {}),
          last_seen_at: new Date(),
        },
        $setOnInsert: { first_seen_at: new Date(), trusted: false },
      },
      { upsert: true, new: true },
    ).lean();
  }

  public async removeDevice(userId: string, deviceId: string): Promise<void> {
    await DeviceModel.deleteOne({ _id: deviceId, user_id: userId });
  }

  public async getConsents(userId: string) {
    return ConsentModel.find({ user_id: userId }).sort({ accepted_at_utc: -1 }).lean();
  }

  public async listBlocks(userId: string) {
    return BlockModel.find({ blocker_id: userId }).sort({ created_at: -1 }).lean();
  }

  public async blockUser(blockerId: string, blockedId: string): Promise<void> {
    if (blockerId === blockedId) {
      throw Errors.validation('Cannot block yourself');
    }
    await BlockModel.updateOne(
      { blocker_id: blockerId, blocked_id: blockedId },
      { $setOnInsert: { blocker_id: blockerId, blocked_id: blockedId } },
      { upsert: true },
    );

    await ChatThreadModel.updateMany(
      { buyer_id: blockerId, seller_id: blockedId },
      { $addToSet: { lock_flags: 'BLOCKED_BY_BUYER' } },
    );
    await ChatThreadModel.updateMany(
      { seller_id: blockerId, buyer_id: blockedId },
      { $addToSet: { lock_flags: 'BLOCKED_BY_SELLER' } },
    );
  }

  public async unblockUser(blockerId: string, blockedId: string): Promise<void> {
    await BlockModel.deleteOne({ blocker_id: blockerId, blocked_id: blockedId });
    await ChatThreadModel.updateMany(
      { buyer_id: blockerId, seller_id: blockedId },
      { $pull: { lock_flags: 'BLOCKED_BY_BUYER' } },
    );
    await ChatThreadModel.updateMany(
      { seller_id: blockerId, buyer_id: blockedId },
      { $pull: { lock_flags: 'BLOCKED_BY_SELLER' } },
    );
  }

  /**
   * Transaction T13: Self-service Account Deletion with unpaid invoice check.
   */
  public async deleteAccount(userId: string): Promise<void> {
    const unpaid = await SellerFeeInvoiceModel.find({
      seller_id: userId,
      status: { $in: ['PENDING', 'OVERDUE'] },
    }).lean();

    if (unpaid.length > 0) {
      throw Errors.conflict('Cannot delete account with unpaid seller fee invoices', {
        unpaidInvoices: unpaid.map((i) => ({ invoice_number: i.invoice_number, total_bdt: i.total_bdt, status: i.status })),
      });
    }

    const activeSessions = await SessionModel.find({ user_id: userId, revoked_at: null }).lean();

    await withTransaction(async (session) => {
      const now = new Date();
      await UserModel.updateOne(
        { _id: userId },
        {
          $set: {
            status: 'DELETED',
            phone_active: false,
            phone_released_at: now,
            nid_active: false,
            nid_ref_encrypted: null,
            deleted_at: now,
            active_slot_count: 0,
            display_name: 'Deleted User',
          },
        },
        { session },
      );

      await ListingModel.updateMany(
        { seller_id: userId, status: { $in: ['DRAFT', 'PENDING_CHECK', 'FLAGGED_REVIEW', 'ACTIVE', 'HIDDEN_SUSPENSION'] } },
        { $set: { status: 'DELETED_BY_SELLER', slot_held: false } },
        { session },
      );

      await ListingImeiModel.updateMany({ seller_id: userId, is_active: true }, { $set: { is_active: false } }, { session });

      await SessionModel.updateMany(
        { user_id: userId, revoked_at: null },
        { $set: { revoked_at: now, revoke_reason: 'ACCOUNT_DELETED' } },
        { session },
      );

      await ChatThreadModel.updateMany(
        { $or: [{ buyer_id: userId }, { seller_id: userId }] },
        { $addToSet: { lock_flags: 'PARTY_RESTRICTED' } },
        { session },
      );

      await DeviceModel.deleteMany({ user_id: userId }, { session });

      await OutboxEventModel.create(
        [
          {
            event_id: uuidv4(),
            event_type: 'ACCOUNT_DELETED',
            payload: { userId, deletedAt: now.toISOString() },
          },
        ],
        { session },
      );
    });

    const redis = getRedis();
    await Promise.all(activeSessions.map((s) => redis.del(`sess:${String(s._id)}`).catch(() => {})));
  }
}

export const accountService = new AccountService();
