'use client';

import { createContext, useCallback, useContext, type ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch, ApiClientError } from '@/lib/apiClient';
import { disconnectChatSocket } from '@/lib/socket';
import type { UserProfile } from '@/types/api';

interface SessionContextValue {
  user: UserProfile | null;
  isLoading: boolean;
  isVerified: boolean;
  isRestricted: boolean;
  refresh: () => Promise<void>;
  logout: () => Promise<void>;
}

const SessionContext = createContext<SessionContextValue | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();

  const query = useQuery<UserProfile | null>({
    queryKey: ['me'],
    queryFn: async () => {
      try {
        const res = await apiFetch<{ user: UserProfile }>('/account/me');
        return res.user;
      } catch (err) {
        if (err instanceof ApiClientError && err.status === 401) {
          return null;
        }
        return null;
      }
    },
    staleTime: 60_000,
    retry: false,
  });

  const refresh = useCallback(async () => {
    await queryClient.invalidateQueries({ queryKey: ['me'] });
  }, [queryClient]);

  const logout = useCallback(async () => {
    try {
      await apiFetch('/auth/logout', { method: 'POST' });
    } catch {
      // clear client state regardless
    }
    if (typeof window !== 'undefined') {
      sessionStorage.removeItem('bk_csrf');
    }
    disconnectChatSocket();
    queryClient.setQueryData(['me'], null);
    queryClient.removeQueries({ queryKey: ['chats'] });
  }, [queryClient]);

  const user = query.data ?? null;
  const isVerified = user?.status === 'VERIFIED';
  const isRestricted = user?.status === 'SUSPENDED' || user?.status === 'BANNED';

  return (
    <SessionContext.Provider
      value={{
        user,
        isLoading: query.isLoading,
        isVerified,
        isRestricted,
        refresh,
        logout,
      }}
    >
      {children}
    </SessionContext.Provider>
  );
}

export function useSession(): SessionContextValue {
  const ctx = useContext(SessionContext);
  if (!ctx) throw new Error('useSession must be used within SessionProvider');
  return ctx;
}
