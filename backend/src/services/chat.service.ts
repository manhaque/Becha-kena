import { v4 as uuidv4 } from 'uuid';
import { deriveChatStatus } from '../domain/chat/deriveChatStatus.js';
import { Errors } from '../domain/errors/AppError.js';
import { OutboxEventModel } from '../repositories/models/audit.models.js';
import { BlockModel, ChatThreadModel, MessageModel } from '../repositories/models/chat.models.js';
import { ListingModel } from '../repositories/models/listing.models.js';
import { withTransaction } from '../repositories/transaction.js';

export class ChatService {
  /**
   * Transaction T14: Create or return existing chat thread between verified buyer and seller.
   */
  public async getOrCreateThread(buyerId: string, listingId: string) {
    try {
      return await this.createThreadTx(buyerId, listingId);
    } catch (err) {
      // concurrent first-chat race: unique (listing_id, buyer_id) hit -> return the thread the other request created
      if ((err as { code?: number }).code === 11000) {
        const existing = await ChatThreadModel.findOne({ listing_id: listingId, buyer_id: buyerId });
        if (existing) return { thread: existing, effectiveStatus: deriveChatStatus(existing.lock_flags) };
      }
      throw err;
    }
  }

  private async createThreadTx(buyerId: string, listingId: string) {
    return withTransaction(async (session) => {
      const listing = await ListingModel.findById(listingId).session(session);
      if (!listing) throw Errors.notFound('Listing not found');
      if (listing.status !== 'ACTIVE') {
        throw Errors.invalidStateTransition('Cannot start chat on a non-active listing');
      }

      const sellerId = String(listing.seller_id);
      if (sellerId === buyerId) {
        throw Errors.validation('Cannot chat on your own listing');
      }

      const block = await BlockModel.findOne({
        $or: [
          { blocker_id: buyerId, blocked_id: sellerId },
          { blocker_id: sellerId, blocked_id: buyerId },
        ],
      })
        .session(session)
        .lean();
      if (block) {
        throw Errors.forbidden('Chat is blocked between these users');
      }

      const existing = await ChatThreadModel.findOne({ listing_id: listingId, buyer_id: buyerId }).session(session);
      if (existing) {
        return { thread: existing, effectiveStatus: deriveChatStatus(existing.lock_flags) };
      }

      const [created] = await ChatThreadModel.create(
        [
          {
            listing_id: listing._id,
            buyer_id: buyerId,
            seller_id: listing.seller_id,
            lock_flags: [],
            listing_snapshot: {
              title: listing.title,
              price_bdt: listing.price_bdt,
              thumb_url: listing.photos[0]?.thumb_url ?? '',
              condition: listing.condition,
            },
            two_sided: false,
            last_message_seq: 0,
            last_message_at: new Date(),
          },
        ],
        { session },
      );

      if (!listing.has_chats) {
        listing.has_chats = true;
        await listing.save({ session });
      }

      return { thread: created, effectiveStatus: deriveChatStatus(created.lock_flags) };
    });
  }

  public async listThreads(userId: string): Promise<Array<Record<string, unknown>>> {
    const threads = await ChatThreadModel.find({
      $or: [{ buyer_id: userId }, { seller_id: userId }],
    })
      .sort({ last_message_at: -1 })
      .lean();

    return threads.map((t) => ({
      ...t,
      effectiveStatus: deriveChatStatus(t.lock_flags),
    }));
  }

  public async getMessages(
    userId: string,
    threadId: string,
    opts?: { afterSeq?: number; beforeSeq?: number; limit?: number },
  ): Promise<{ thread: Record<string, unknown>; messages: Array<Record<string, unknown>> }> {
    const thread = await ChatThreadModel.findById(threadId).lean();
    if (!thread) throw Errors.notFound('Chat thread not found');
    if (String(thread.buyer_id) !== userId && String(thread.seller_id) !== userId) {
      throw Errors.forbidden();
    }

    const filter: Record<string, unknown> = { thread_id: threadId };
    if (opts?.afterSeq !== undefined) {
      filter.seq = { $gt: opts.afterSeq };
    } else if (opts?.beforeSeq !== undefined) {
      filter.seq = { $lt: opts.beforeSeq };
    }

    const limit = Math.min(100, Math.max(1, opts?.limit ?? 50));
    const messages = await MessageModel.find(filter)
      .sort({ seq: opts?.afterSeq !== undefined ? 1 : -1 })
      .limit(limit)
      .lean();

    return {
      thread: { ...thread, effectiveStatus: deriveChatStatus(thread.lock_flags) },
      messages: opts?.afterSeq !== undefined ? messages : messages.reverse(),
    };
  }

  public async sendMessage(userId: string, threadId: string, body: string, clientMsgId: string) {
    const thread = await ChatThreadModel.findById(threadId);
    if (!thread) throw Errors.notFound('Chat thread not found');

    const isBuyer = String(thread.buyer_id) === userId;
    const isSeller = String(thread.seller_id) === userId;
    if (!isBuyer && !isSeller) throw Errors.forbidden();

    const effective = deriveChatStatus(thread.lock_flags);
    if (effective !== 'ACTIVE') {
      throw Errors.forbidden(`Chat thread is not active (${effective})`);
    }

    const existing = await MessageModel.findOne({ thread_id: threadId, client_msg_id: clientMsgId }).lean();
    if (existing) {
      return { message: existing, deduplicated: true, recipientId: isBuyer ? String(thread.seller_id) : String(thread.buyer_id) };
    }

    const updatedThread = await ChatThreadModel.findOneAndUpdate(
      { _id: threadId },
      {
        $inc: { last_message_seq: 1 },
        $set: {
          last_message_at: new Date(),
          ...(isSeller && !thread.two_sided ? { two_sided: true } : {}),
        },
      },
      { new: true },
    );

    const seq = updatedThread!.last_message_seq;
    const msg = await MessageModel.create({
      thread_id: threadId,
      seq,
      sender_id: userId,
      client_msg_id: clientMsgId,
      body: body.trim(),
    });

    const recipientId = isBuyer ? String(thread.seller_id) : String(thread.buyer_id);

    await OutboxEventModel.create({
      event_id: uuidv4(),
      event_type: 'CHAT_MESSAGE_SENT',
      payload: {
        threadId,
        messageId: String(msg._id),
        senderId: userId,
        recipientId,
        body: msg.body,
        notificationType: 'N-12',
        userId: recipientId,
      },
    });

    return { message: msg, deduplicated: false, recipientId };
  }

  public async markRead(userId: string, threadId: string): Promise<void> {
    const thread = await ChatThreadModel.findById(threadId).lean();
    if (!thread) throw Errors.notFound('Chat thread not found');
    if (String(thread.buyer_id) !== userId && String(thread.seller_id) !== userId) {
      throw Errors.forbidden();
    }

    await MessageModel.updateMany(
      { thread_id: threadId, sender_id: { $ne: userId }, read_at: null },
      { $set: { read_at: new Date() } },
    );
  }
}

export const chatService = new ChatService();
