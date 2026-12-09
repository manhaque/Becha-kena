import type { Server as HttpServer } from 'http';
import jwt from 'jsonwebtoken';
import { Server } from 'socket.io';
import { env } from '../../config/env.js';
import { getRedis } from '../../config/redis.js';
import { logger } from '../../config/logger.js';
import { ChatThreadModel } from '../../repositories/models/chat.models.js';
import { UserModel } from '../../repositories/models/identity.models.js';
import { chatService } from '../../services/chat.service.js';

async function isThreadParticipant(userId: string, threadId: string): Promise<boolean> {
  if (!/^[a-f\d]{24}$/i.test(threadId)) return false;
  const t = await ChatThreadModel.findById(threadId).select('buyer_id seller_id').lean();
  return Boolean(t && (String(t.buyer_id) === userId || String(t.seller_id) === userId));
}

export function setupSocketGateway(httpServer: HttpServer): Server {
  const io = new Server(httpServer, {
    cors: {
      origin: [env.WEB_ORIGIN],
      credentials: true,
    },
  });

  const v1 = io.of('/v1');

  v1.use(async (socket, next) => {
    const cookieHeader = socket.handshake.headers.cookie ?? '';
    const cookieToken = /(?:^|;\s*)bk_session=([^;]+)/.exec(cookieHeader)?.[1];
    const token =
      (socket.handshake.auth?.token as string | undefined) ??
      socket.handshake.headers.authorization?.replace(/^Bearer\s+/i, '') ??
      cookieToken;
    if (!token) {
      next(new Error('UNAUTHORIZED'));
      return;
    }
    try {
      const decoded = jwt.verify(token, env.JWT_ACCESS_SECRET) as { sub: string; sid: string; actorType: string };
      if (decoded.actorType !== 'USER') {
        next(new Error('FORBIDDEN'));
        return;
      }

      // same revocation + status guarantees as the REST API
      const cached = await getRedis()
        .get(`sess:${decoded.sid}`)
        .catch(() => null);
      if (cached) {
        const rec = JSON.parse(cached) as { revoked: boolean; expiresAt: number };
        if (rec.revoked || rec.expiresAt <= Date.now()) {
          next(new Error('SESSION_REVOKED'));
          return;
        }
      }
      const user = await UserModel.findById(decoded.sub).select('status').lean();
      if (!user || user.status !== 'VERIFIED') {
        next(new Error('FORBIDDEN'));
        return;
      }

      socket.data.userId = decoded.sub;
      socket.data.sessionId = decoded.sid;
      next();
    } catch {
      next(new Error('UNAUTHORIZED'));
    }
  });

  v1.on('connection', (socket) => {
    const userId = socket.data.userId as string;
    void socket.join(`user:${userId}`);

    socket.on('thread:join', async (threadId: string, ack?: (r: { ok: boolean }) => void) => {
      const allowed = typeof threadId === 'string' && (await isThreadParticipant(userId, threadId));
      if (allowed) await socket.join(`thread:${threadId}`);
      if (typeof ack === 'function') ack({ ok: allowed });
    });

    socket.on('message:send', async (payload: { threadId: string; body: string; clientMsgId: string }, ack) => {
      try {
        const res = await chatService.sendMessage(userId, payload.threadId, payload.body, payload.clientMsgId);
        // union of rooms => each socket receives the event exactly once
        v1.to(`thread:${payload.threadId}`).to(`user:${res.recipientId}`).emit('message:new', res.message);
        if (typeof ack === 'function') ack({ ok: true, message: res.message });
      } catch (err) {
        logger.warn({ err, userId }, 'Socket message:send failed');
        if (typeof ack === 'function') ack({ ok: false, error: (err as Error).message });
      }
    });

    socket.on('typing:start', (threadId: string) => {
      if (socket.rooms.has(`thread:${threadId}`)) {
        socket.to(`thread:${threadId}`).emit('typing:start', { threadId, userId });
      }
    });

    socket.on('typing:stop', (threadId: string) => {
      if (socket.rooms.has(`thread:${threadId}`)) {
        socket.to(`thread:${threadId}`).emit('typing:stop', { threadId, userId });
      }
    });

    socket.on('thread:read', async (threadId: string) => {
      try {
        await chatService.markRead(userId, threadId);
        socket.to(`thread:${threadId}`).emit('thread:read', { threadId, userId });
      } catch {
        // ignore
      }
    });
  });

  return io;
}
