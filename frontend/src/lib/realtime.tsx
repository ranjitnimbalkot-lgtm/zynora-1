import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { api, createSocket, getAccessToken } from './api';
import { useAuth } from './auth';
import { useToast } from './toast';
import type { WSEvent } from './types';

type Handler = (event: WSEvent) => void;

interface RealtimeContextValue {
  subscribe: (handler: Handler) => () => void;
  unread: number;
  refreshUnread: () => Promise<void>;
  connected: boolean;
}

const RealtimeContext = createContext<RealtimeContextValue>({
  subscribe: () => () => undefined,
  unread: 0,
  refreshUnread: async () => undefined,
  connected: false,
});

export function RealtimeProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const { toast } = useToast();
  const handlers = useRef(new Set<Handler>());
  const [unread, setUnread] = useState(0);
  const [connected, setConnected] = useState(false);

  const subscribe = useCallback((handler: Handler) => {
    handlers.current.add(handler);
    return () => { handlers.current.delete(handler); };
  }, []);

  const refreshUnread = useCallback(async () => {
    if (!getAccessToken()) { setUnread(0); return; }
    try {
      const data = await api.get<{ count: number }>('/notifications/unread-count');
      setUnread(data.count);
    } catch {
      /* keep the last known count */
    }
  }, []);

  useEffect(() => {
    if (!user) { setConnected(false); setUnread(0); return; }
    void refreshUnread();
    const token = getAccessToken();
    if (!token) return;
    const socket = createSocket(token, (event) => {
      if (event.type === 'notification') setUnread((value) => value + 1);
      if (event.type === 'notification' && typeof event.data?.body === 'string') {
        toast(event.data.body, 'info');
      }
      handlers.current.forEach((handler) => handler(event));
    }, (status) => setConnected(status === 'open'));
    return () => socket.close();
  }, [user?.id, refreshUnread, toast]);

  const value = useMemo(() => ({ subscribe, unread, refreshUnread, connected }),
    [subscribe, unread, refreshUnread, connected]);

  return <RealtimeContext.Provider value={value}>{children}</RealtimeContext.Provider>;
}

export function useRealtime(): RealtimeContextValue {
  return useContext(RealtimeContext);
}
