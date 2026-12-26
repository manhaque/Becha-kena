'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { Ban, Flag, Send } from 'lucide-react';
import { RequireAuth } from '@/components/layout/RequireAuth';
import { ReportModal } from '@/components/safety/ReportModal';
import { Badge, Button, Card, Input, Spinner, useToast } from '@/components/ui';
import { useSession } from '@/features/auth/useSession';
import { apiFetch } from '@/lib/apiClient';
import { mapApiError } from '@/lib/errors';
import { formatBDT } from '@/lib/format';
import { getChatSocket } from '@/lib/socket';
import type { ChatThread } from '@/types/api';

interface ChatMessage {
  _id: string;
  seq: number;
  sender_id: string;
  client_msg_id: string;
  body: string;
  created_at: string;
}

function ChatRoom() {
  const { threadId } = useParams<{ threadId: string }>();
  const { user, isVerified } = useSession();
  const { toast } = useToast();
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const [thread, setThread] = useState<ChatThread | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [typingOther, setTypingOther] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    if (!threadId || !user) return;
    let active = true;

    apiFetch<{ thread: ChatThread; messages: ChatMessage[] }>(`/chats/${threadId}/messages?limit=50`)
      .then((res) => {
        if (!active) return;
        setThread(res.thread);
        setMessages(res.messages);
        void apiFetch(`/chats/${threadId}/read`, { method: 'POST' }).catch(() => {});
      })
      .catch((err) => {
        toast({ title: 'Could not load chat', description: mapApiError(err).message, tone: 'error' });
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    const socket = getChatSocket();
    if (!socket.connected) socket.connect();

    const onConnect = () => {
      setConnected(true);
      socket.emit('thread:join', threadId);
    };
    const onDisconnect = () => setConnected(false);
    const onMessage = (msg: ChatMessage) => {
      setMessages((prev) => {
        if (prev.some((m) => m._id === msg._id || m.client_msg_id === msg.client_msg_id)) return prev;
        return [...prev, msg];
      });
    };
    const onTypingStart = (p: { threadId: string; userId: string }) => {
      if (p.threadId === threadId && p.userId !== user._id) setTypingOther(true);
    };
    const onTypingStop = (p: { threadId: string; userId: string }) => {
      if (p.threadId === threadId && p.userId !== user._id) setTypingOther(false);
    };

    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('message:new', onMessage);
    socket.on('typing:start', onTypingStart);
    socket.on('typing:stop', onTypingStop);

    if (socket.connected) onConnect();

    return () => {
      active = false;
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off('message:new', onMessage);
      socket.off('typing:start', onTypingStart);
      socket.off('typing:stop', onTypingStop);
    };
  }, [threadId, user, toast]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  async function handleSend(e: FormEvent) {
    e.preventDefault();
    const trimmed = text.trim();
    if (!trimmed || !thread || !user) return;
    setSending(true);
    const clientMsgId = crypto.randomUUID();
    setText('');

    try {
      const res = await apiFetch<{ message: ChatMessage }>(`/chats/${thread._id}/messages`, {
        method: 'POST',
        body: JSON.stringify({ body: trimmed, client_msg_id: clientMsgId }),
      });
      setMessages((prev) => {
        if (prev.some((m) => m._id === res.message._id || m.client_msg_id === res.message.client_msg_id)) return prev;
        return [...prev, res.message];
      });
      const socket = getChatSocket();
      if (socket.connected) socket.emit('typing:stop', thread._id);
    } catch (err) {
      setText(trimmed);
      toast({ title: 'Message failed', description: mapApiError(err).message, tone: 'error' });
    } finally {
      setSending(false);
    }
  }

  async function handleBlock() {
    if (!thread || !user) return;
    const otherId = thread.buyer_id === user._id ? thread.seller_id : thread.buyer_id;
    try {
      await apiFetch('/account/blocks', {
        method: 'POST',
        idempotent: true,
        body: JSON.stringify({ blocked_user_id: otherId }),
      });
      toast({ title: 'User blocked', tone: 'success' });
      setThread({ ...thread, effectiveStatus: 'BLOCKED' });
    } catch (err) {
      toast({ title: 'Could not block', description: mapApiError(err).message, tone: 'error' });
    }
  }

  if (loading) return <div className="flex justify-center py-20"><Spinner className="h-8 w-8" /></div>;
  if (!thread) return null;

  const canSend = thread.effectiveStatus === 'ACTIVE' && isVerified;

  return (
    <div className="mx-auto flex h-[calc(100vh-140px)] max-w-4xl flex-col px-4 py-6 md:px-6">
      {/* Header */}
      <Card className="mb-3 flex flex-wrap items-center justify-between gap-3 p-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Link href="/chats" className="text-xs font-semibold text-brand-700 hover:underline">← Chats</Link>
            <Badge variant={thread.effectiveStatus === 'ACTIVE' ? 'verified' : 'neutral'}>{thread.effectiveStatus}</Badge>
            <span className="text-[11px] text-ink-500">{connected ? '● Live' : '○ Syncing'}</span>
          </div>
          <Link href={`/listings/${thread.listing_id}`} className="mt-1 block truncate text-sm font-extrabold text-ink-900 hover:text-brand-700">
            {thread.listing_snapshot.title} — {formatBDT(thread.listing_snapshot.price_bdt)}
          </Link>
        </div>
        <div className="flex gap-2">
          <Button size="sm" variant="ghost" onClick={handleBlock}>
            <Ban className="h-4 w-4" /> Block
          </Button>
          <Button size="sm" variant="ghost" className="text-danger-500" onClick={() => setReportOpen(true)}>
            <Flag className="h-4 w-4" /> Report
          </Button>
        </div>
      </Card>

      {/* Safety strip */}
      <div className="mb-3 rounded-xl bg-warning-100/70 px-3 py-2 text-xs text-ink-700">
        <strong>Safety tip:</strong> Never send advance payment before inspecting the device in person.
      </div>

      {/* Messages */}
      <div className="flex-1 space-y-2 overflow-y-auto rounded-2xl border border-ink-300/60 bg-white p-4">
        {messages.map((m) => {
          const mine = m.sender_id === user?._id;
          return (
            <div key={m._id} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
              <div
                className={`max-w-[78%] rounded-2xl px-4 py-2 text-sm ${
                  mine ? 'bg-brand-700 text-white' : 'bg-cream-100 text-ink-900'
                }`}
              >
                <p className="whitespace-pre-wrap break-words">{m.body}</p>
              </div>
            </div>
          );
        })}
        {typingOther && <p className="text-xs italic text-ink-500">Typing…</p>}
        <div ref={bottomRef} />
      </div>

      {/* Composer */}
      {canSend ? (
        <form onSubmit={handleSend} className="mt-3 flex gap-2">
          <Input
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              const socket = getChatSocket();
              if (socket.connected) socket.emit('typing:start', thread._id);
            }}
            maxLength={1000}
            placeholder="Type a message..."
            className="flex-1"
          />
          <Button type="submit" loading={sending}>
            <Send className="h-4 w-4" /> Send
          </Button>
        </form>
      ) : (
        <div className="mt-3 rounded-xl bg-cream-100 px-4 py-3 text-center text-xs font-semibold text-ink-700">
          {!isVerified
            ? 'Verify your NID to send messages.'
            : `This conversation is read-only (${thread.effectiveStatus}).`}
        </div>
      )}

      <ReportModal open={reportOpen} onClose={() => setReportOpen(false)} targetType="CHAT" targetId={thread._id} />
    </div>
  );
}

export default function ChatRoomPage() {
  return (
    <RequireAuth>
      <ChatRoom />
    </RequireAuth>
  );
}
