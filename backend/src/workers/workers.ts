import { Worker, type Job } from 'bullmq';
import { getAppConfig } from '../config/appConfig.js';
import { logger } from '../config/logger.js';
import { fcmService } from '../infrastructure/push/FcmService.js';
import { bullConnection, getQueue, QUEUE_NAMES } from '../infrastructure/queue/queues.js';
import { kycS3Storage } from '../infrastructure/storage/KycS3StorageAdapter.js';
import { NotificationModel, OutboxEventModel } from '../repositories/models/audit.models.js';
import { SellerFeeInvoiceModel } from '../repositories/models/billing.models.js';
import { ChatThreadModel } from '../repositories/models/chat.models.js';
import { UserModel } from '../repositories/models/identity.models.js';
import { KycSubmissionModel } from '../repositories/models/kyc.models.js';
import { ListingImeiModel, ListingModel, PhotoHashModel } from '../repositories/models/listing.models.js';
import { EnforcementProposalModel, FraudSignalModel, ModerationCaseModel } from '../repositories/models/moderation.models.js';
import { withTransaction } from '../repositories/transaction.js';

export async function runOutboxDispatchBatch(): Promise<number> {
  let processedCount = 0;

  for (let i = 0; i < 50; i++) {
    // atomic claim so two worker processes never dispatch the same event twice
    const evt = await OutboxEventModel.findOneAndUpdate(
      { status: 'PENDING' },
      { $set: { status: 'PROCESSING' } },
      { sort: { created_at: 1 }, new: true },
    );
    if (!evt) break;
    try {
      if (evt.event_type === 'LISTING_AUTO_CHECK_REQUESTED') {
        await getQueue(QUEUE_NAMES.LISTING_AUTO_CHECK).add('check', evt.payload);
      } else if (evt.payload?.notificationType && evt.payload?.userId) {
        const userId = String(evt.payload.userId);
        const type = String(evt.payload.notificationType);
        await NotificationModel.create({
          user_id: userId,
          type,
          title: `Becha-Kena: ${evt.event_type}`,
          body: `Update on ${evt.event_type}`,
        });
        await fcmService.sendToUser(userId, {
          title: 'Becha-Kena',
          body: `Update: ${evt.event_type}`,
        });
      }

      evt.status = 'PROCESSED';
      evt.processed_at = new Date();
      await evt.save();
      processedCount += 1;
    } catch (err) {
      evt.attempts += 1;
      evt.status = evt.attempts >= 5 ? 'DEAD_LETTER' : 'PENDING';
      await evt.save();
      logger.error({ err, eventId: evt.event_id }, 'Outbox event processing failed');
    }
  }
  return processedCount;
}

export async function runListingAutoCheck(listingId: string): Promise<void> {
  const cfg = await getAppConfig();
  const listing = await ListingModel.findById(listingId);
  if (!listing || listing.status !== 'PENDING_CHECK') return;

  const now = new Date();
  const reasons: string[] = [];

  // 1) scam-keyword heuristics on title/description
  const text = `${listing.title} ${listing.description}`.toLowerCase();
  const scamPhrases = ['advance payment', 'bkash first', 'send money first', 'western union', 'whatsapp only'];
  if (scamPhrases.some((p) => text.includes(p))) reasons.push('SCAM_KEYWORD');

  // 2) the same photo already used by another seller's live listing
  const hashes = listing.photos.map((p) => p.phash);
  if (hashes.length > 0) {
    const dup = await PhotoHashModel.find({
      phash: { $in: hashes },
      seller_id: { $ne: listing.seller_id },
    })
      .select('listing_id')
      .lean();
    if (dup.length > 0) {
      const live = await ListingModel.countDocuments({
        _id: { $in: dup.map((d) => d.listing_id) },
        status: { $in: ['ACTIVE', 'PENDING_CHECK', 'FLAGGED_REVIEW'] },
      });
      if (live > 0) reasons.push('DUPLICATE_PHOTO_OTHER_SELLER');
    }
  }

  if (reasons.length > 0) {
    listing.status = 'FLAGGED_REVIEW';
    await listing.save();
    await FraudSignalModel.create({
      type: reasons.includes('SCAM_KEYWORD') ? 'SCAM_KEYWORD' : 'DEVICE_CLUSTER',
      subject_id: listing.seller_id,
      score: 60,
      metadata: { listingId: String(listing._id), reasons },
    });
    return;
  }

  listing.status = 'ACTIVE';
  listing.published_at = now;
  listing.expires_at = new Date(now.getTime() + cfg.listing_ttl_days * 86400 * 1000);
  await listing.save();
  await NotificationModel.create({
    user_id: listing.seller_id,
    type: 'N-08',
    title: 'Your listing is live',
    body: `"${listing.title}" is now visible to buyers.`,
  });
}

export async function runListingExpiryCron(): Promise<number> {
  const now = new Date();
  const expired = await ListingModel.find({ status: 'ACTIVE', expires_at: { $lte: now } }).limit(100);
  for (const l of expired) {
    await withTransaction(async (session) => {
      l.status = 'EXPIRED';
      l.slot_held = false;
      await l.save({ session });
      await UserModel.updateOne(
        { _id: l.seller_id, active_slot_count: { $gt: 0 } },
        { $inc: { active_slot_count: -1 } },
        { session },
      );
      await ListingImeiModel.updateMany({ listing_id: l._id, is_active: true }, { $set: { is_active: false } }, { session });
      await ChatThreadModel.updateMany(
        { listing_id: l._id },
        { $addToSet: { lock_flags: 'LISTING_CLOSED:EXPIRED' } },
        { session },
      );
    });
  }
  return expired.length;
}

export async function runSuspensionExpiryCron(): Promise<number> {
  const now = new Date();
  const due = await UserModel.find({ status: 'SUSPENDED', suspended_until: { $lte: now } })
    .select('_id')
    .lean();
  if (due.length === 0) return 0;
  const ids = due.map((u) => u._id);
  const res = await UserModel.updateMany(
    { _id: { $in: ids } },
    { $set: { status: 'VERIFIED', suspended_until: null, suspension_reason: null } },
  );
  // listings hidden by the suspension must come back, otherwise sellers lose them forever
  await ListingModel.updateMany(
    { seller_id: { $in: ids }, status: 'HIDDEN_SUSPENSION', hidden_reason: 'SUSPENSION' },
    { $set: { status: 'ACTIVE', hidden_reason: null } },
  );
  return res.modifiedCount;
}

export async function runFeeOverdueCron(): Promise<number> {
  const now = new Date();
  const res = await SellerFeeInvoiceModel.updateMany(
    { status: 'PENDING', due_at: { $lt: now } },
    { $set: { status: 'OVERDUE' } },
  );
  return res.modifiedCount;
}

export async function runKycRetentionPurgeCron(): Promise<number> {
  const now = new Date();
  const subs = await KycSubmissionModel.find({
    retention_purge_at: { $lte: now },
    fields_purged_at: null,
  }).limit(50);

  for (const sub of subs) {
    const keysToDelete = [sub.selfie_key, sub.front_key, sub.back_key, sub.video_key].filter(
      (k): k is string => Boolean(k),
    );
    await kycS3Storage.deleteObjects(keysToDelete);
    sub.typed_fields_encrypted = null;
    sub.admin_confirmed_fields_encrypted = null;
    sub.fields_purged_at = now;
    await sub.save();
  }
  return subs.length;
}

export async function runSlotReconcileCron(): Promise<number> {
  const verifiedUsers = await UserModel.find({ status: { $in: ['VERIFIED', 'SUSPENDED'] } })
    .select('_id active_slot_count')
    .limit(200)
    .lean();

  let fixed = 0;
  for (const u of verifiedUsers) {
    const actualHeld = await ListingModel.countDocuments({ seller_id: u._id, slot_held: true });
    if (actualHeld !== u.active_slot_count) {
      await UserModel.updateOne({ _id: u._id }, { $set: { active_slot_count: actualHeld } });
      await FraudSignalModel.create({
        type: 'SLOT_DRIFT',
        subject_id: u._id,
        score: 20,
        metadata: { recorded: u.active_slot_count, actualHeld },
      });
      fixed += 1;
    }
  }
  return fixed;
}

export async function runSlaWatchdogCron(): Promise<void> {
  const now = new Date();
  await ModerationCaseModel.updateMany(
    { is_open: true, claim_expires_at: { $lt: now } },
    { $set: { claimed_by: null, claim_expires_at: null } },
  );
  await EnforcementProposalModel.updateMany(
    { status: 'PENDING', expires_at: { $lt: now } },
    { $set: { status: 'EXPIRED' } },
  );
}

export function startWorkers(): Worker[] {
  const outboxWorker = new Worker(
    QUEUE_NAMES.OUTBOX,
    async () => {
      await runOutboxDispatchBatch();
    },
    { connection: bullConnection },
  );

  const listingCheckWorker = new Worker(
    QUEUE_NAMES.LISTING_AUTO_CHECK,
    async (job: Job<{ listingId: string }>) => {
      await runListingAutoCheck(job.data.listingId);
    },
    { connection: bullConnection },
  );

  const expiryWorker = new Worker(
    QUEUE_NAMES.LISTING_EXPIRY,
    async () => {
      await runListingExpiryCron();
      await runSuspensionExpiryCron();
      await runFeeOverdueCron();
      await runSlaWatchdogCron();
    },
    { connection: bullConnection },
  );

  const kycPurgeWorker = new Worker(
    QUEUE_NAMES.KYC_RETENTION_PURGE,
    async () => {
      await runKycRetentionPurgeCron();
      await runSlotReconcileCron();
    },
    { connection: bullConnection },
  );

  return [outboxWorker, listingCheckWorker, expiryWorker, kycPurgeWorker];
}
