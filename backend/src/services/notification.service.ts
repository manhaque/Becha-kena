import { Types } from 'mongoose';
import { Errors } from '../domain/errors/AppError.js';
import { NotificationModel } from '../repositories/models/audit.models.js';

export class NotificationService {
  public async listNotifications(userId: string, opts: { limit?: number; before?: string }) {
    const limit = Math.min(50, Math.max(1, opts.limit ?? 20));
    const filter: Record<string, unknown> = { user_id: userId };

    if (opts.before) {
      if (!Types.ObjectId.isValid(opts.before)) {
        throw Errors.validation('Invalid before cursor');
      }
      filter._id = { $lt: new Types.ObjectId(opts.before) };
    }

    const rows = await NotificationModel.find(filter)
      .sort({ _id: -1 })
      .limit(limit + 1)
      .select('_id type title body deep_link read_at created_at')
      .lean();

    const hasMore = rows.length > limit;
    const items = hasMore ? rows.slice(0, limit) : rows;
    const nextCursor = hasMore ? String(items[items.length - 1]._id) : null;

    return { items, nextCursor };
  }

  public async markRead(userId: string, ids?: string[]): Promise<{ updated: number }> {
    const filter: Record<string, unknown> = { user_id: userId, read_at: null };
    if (ids && ids.length > 0) {
      const validIds = ids.filter((id) => Types.ObjectId.isValid(id)).map((id) => new Types.ObjectId(id));
      if (validIds.length === 0) return { updated: 0 };
      filter._id = { $in: validIds };
    }

    const res = await NotificationModel.updateMany(filter, { $set: { read_at: new Date() } });
    return { updated: res.modifiedCount };
  }
}

export const notificationService = new NotificationService();
