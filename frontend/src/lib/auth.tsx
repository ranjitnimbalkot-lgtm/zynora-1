import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { api, clearTokens, fetchMe, getAccessToken, loginRequest, logoutRequest, onAuthChange } from './api';
import type { Me } from './types';

interface AuthContextValue {
  user: Me | null;
  loading: boolean;
  login: (identifier: string, password: string) => Promise<Me>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
  updateProfile: (patch: Partial<Me>) => Promise<Me | null>;
  setUser: (user: Me | null) => void;
}

const AuthContext = createContext<AuthContextValue>({
  user: null,
  loading: true,
  login: async () => { throw new Error('Auth provider missing'); },
  logout: async () => undefined,
  refreshUser: async () => undefined,
  updateProfile: async () => null,
  setUser: () => undefined,
});

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<Me | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const load = async () => {
      if (!getAccessToken()) {
        if (active) setLoading(false);
        return;
      }
      try {
        const me = await fetchMe();
        if (active) setUser(me);
      } catch {
        clearTokens();
        if (active) setUser(null);
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    const unsubscribe = onAuthChange(() => {
      if (!getAccessToken()) setUser(null);
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  const login = useCallback(async (identifier: string, password: string) => {
    const me = await loginRequest(identifier, password);
    setUser(me);
    return me;
  }, []);

  const logout = useCallback(async () => {
    await logoutRequest();
    setUser(null);
  }, []);

  const refreshUser = useCallback(async () => {
    if (!getAccessToken()) return;
    try {
      setUser(await fetchMe());
    } catch {
      /* keep the current user on transient failures */
    }
  }, []);

  const updateProfile = useCallback(async (patch: Partial<Me>) => {
    if (!user) return null;
    const updated = await api.patch<Me>('/auth/me', patch);
    setUser({ ...user, ...updated });
    return updated;
  }, [user]);

  const value = useMemo(() => ({ user, loading, login, logout, refreshUser, updateProfile, setUser }),
    [user, loading, login, logout, refreshUser, updateProfile]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  return useContext(AuthContext);
}
