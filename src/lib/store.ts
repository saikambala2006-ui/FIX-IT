import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { apiFetch } from './api';
import { Notification, User } from './types';

interface AuthState {
  user: User | null;
  token: string | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  error: string | null;
  login: (email: string, password: string) => Promise<boolean>;
  logout: () => Promise<void>;
  refreshMe: () => Promise<void>;
  clearError: () => void;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => ({
      user: null,
      token: null,
      isAuthenticated: false,
      isLoading: false,
      error: null,

      login: async (email: string, password: string) => {
        set({ isLoading: true, error: null });
        try {
          const res = await apiFetch<{ access_token: string; user: User }>('/auth/login', {
            method: 'POST',
            body: JSON.stringify({ email, password }),
          });
          set({
            user: res.user,
            token: res.access_token,
            isAuthenticated: true,
            isLoading: false,
          });
          return true;
        } catch (err) {
          set({
            error: err instanceof Error ? err.message : 'Login failed',
            isLoading: false,
          });
          return false;
        }
      },

      logout: async () => {
        try {
          if (get().token) {
            await apiFetch('/auth/logout', { method: 'POST' });
          }
        } catch {
          // Ignore logout network error
        } finally {
          set({ user: null, token: null, isAuthenticated: false, error: null });
        }
      },

      refreshMe: async () => {
        const token = get().token;
        if (!token) return;
        try {
          const me = await apiFetch<User>('/auth/me');
          set({ user: me, isAuthenticated: true });
        } catch {
          set({ user: null, token: null, isAuthenticated: false });
        }
      },

      clearError: () => set({ error: null }),
    }),
    {
      name: 'fixit-auth',
      partialize: (state) => ({
        user: state.user,
        token: state.token,
        isAuthenticated: state.isAuthenticated,
      }),
    }
  )
);

interface NotificationState {
  notifications: Notification[];
  unreadCount: number;
  fetchNotifications: () => Promise<void>;
  markAsRead: (id: string) => Promise<void>;
  markAllAsRead: () => Promise<void>;
}

export const useNotificationStore = create<NotificationState>()((set, get) => ({
  notifications: [],
  unreadCount: 0,

  fetchNotifications: async () => {
    try {
      const items = await apiFetch<Notification[]>('/notifications');
      set({
        notifications: items,
        unreadCount: items.filter((n) => !n.is_read).length,
      });
    } catch {
      // Keep current state on transient failure
    }
  },

  markAsRead: async (id: string) => {
    try {
      await apiFetch(`/notifications/${id}/read`, { method: 'PATCH' });
      const updated = get().notifications.map((n) =>
        n.id === id ? { ...n, is_read: true } : n
      );
      set({
        notifications: updated,
        unreadCount: updated.filter((n) => !n.is_read).length,
      });
    } catch {
      // Ignore
    }
  },

  markAllAsRead: async () => {
    try {
      await apiFetch('/notifications/read-all', { method: 'POST' });
      const updated = get().notifications.map((n) => ({ ...n, is_read: true }));
      set({ notifications: updated, unreadCount: 0 });
    } catch {
      // Ignore
    }
  },
}));
