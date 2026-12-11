import { create } from 'zustand';
import type { AuthUser } from '../types/music';
import { ApiError, apiRequest } from '../services/api';

const CACHED_USER_KEY = 'sw_cached_user';

function readCachedUser(): AuthUser | null {
  try {
    const raw = localStorage.getItem(CACHED_USER_KEY);
    return raw ? (JSON.parse(raw) as AuthUser) : null;
  } catch {
    return null;
  }
}

function writeCachedUser(user: AuthUser | null): void {
  try {
    if (user) {
      localStorage.setItem(CACHED_USER_KEY, JSON.stringify(user));
    } else {
      localStorage.removeItem(CACHED_USER_KEY);
    }
  } catch {
    // ignore storage quota errors
  }
}

interface AuthState {
  user: AuthUser | null;
  loading: boolean;
  checked: boolean;
  checkAuth: () => Promise<void>;
  login: (username: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
}

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  loading: false,
  checked: false,

  checkAuth: async () => {
    set({ loading: true });
    try {
      const data = await apiRequest<{ user: AuthUser }>('/api/auth/me');
      writeCachedUser(data.user);
      set({ user: data.user, loading: false, checked: true });
    } catch (err) {
      if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
        writeCachedUser(null);
        set({ user: null, loading: false, checked: true });
      } else {
        // Offline or transient network failure: preserve signed-in session for offline playback
        const cached = readCachedUser();
        set({ user: cached, loading: false, checked: true });
      }
    }
  },

  login: async (username, password) => {
    set({ loading: true });
    try {
      const data = await apiRequest<{ user: AuthUser }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ username, password }),
      });
      writeCachedUser(data.user);
      set({ user: data.user, loading: false, checked: true });
    } catch (err) {
      set({ loading: false });
      throw err;
    }
  },

  logout: async () => {
    await apiRequest('/api/auth/logout', { method: 'POST' }).catch(() => {});
    writeCachedUser(null);
    set({ user: null });
  },
}));
