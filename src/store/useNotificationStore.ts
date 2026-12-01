import { create } from "zustand";
import { persist } from "zustand/middleware";

export type NotificationCategory = "task" | "habit" | "event" | "system";

export interface AppNotification {
  id: string;
  title: string;
  body: string;
  category: NotificationCategory;
  href?: string;
  createdAt: string;
  read: boolean;
}

export interface WebNotificationPreferences {
  enabled: boolean;
  browserPush: boolean;
  taskReminders: boolean;
  habitReminders: boolean;
  eventReminders: boolean;
  eventLeadMinutes: 0 | 15 | 30;
}

interface NotificationState {
  preferences: WebNotificationPreferences;
  notifications: AppNotification[];
  firedKeys: Record<string, string>;
  updatePreferences: (patch: Partial<WebNotificationPreferences>) => void;
  addNotification: (
    item: Omit<AppNotification, "id" | "createdAt" | "read"> & { dedupeKey?: string }
  ) => AppNotification | null;
  markRead: (id: string) => void;
  markAllRead: () => void;
  clearAll: () => void;
  hasFired: (key: string) => boolean;
  markFired: (key: string) => void;
}

export const useNotificationStore = create<NotificationState>()(
  persist(
    (set, get) => ({
      preferences: {
        enabled: true,
        browserPush: true,
        taskReminders: true,
        habitReminders: true,
        eventReminders: true,
        eventLeadMinutes: 15,
      },
      notifications: [],
      firedKeys: {},

      updatePreferences: (patch) =>
        set((state) => ({
          preferences: { ...state.preferences, ...patch },
        })),

      addNotification: ({ dedupeKey, ...rest }) => {
        const state = get();
        if (dedupeKey && state.firedKeys[dedupeKey]) {
          return null;
        }
        const entry: AppNotification = {
          ...rest,
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          createdAt: new Date().toISOString(),
          read: false,
        };

        // Prune firedKeys older than 7 days to keep storage tidy
        const cutoff = Date.now() - 7 * 24 * 60 * 60 * 1000;
        const nextFired: Record<string, string> = {};
        for (const [k, ts] of Object.entries(state.firedKeys)) {
          if (new Date(ts).getTime() > cutoff) nextFired[k] = ts;
        }
        if (dedupeKey) {
          nextFired[dedupeKey] = entry.createdAt;
        }

        set({
          notifications: [entry, ...state.notifications].slice(0, 50),
          firedKeys: nextFired,
        });
        return entry;
      },

      markRead: (id) =>
        set((state) => ({
          notifications: state.notifications.map((n) =>
            n.id === id ? { ...n, read: true } : n
          ),
        })),

      markAllRead: () =>
        set((state) => ({
          notifications: state.notifications.map((n) => ({ ...n, read: true })),
        })),

      clearAll: () => set({ notifications: [] }),

      hasFired: (key) => Boolean(get().firedKeys[key]),

      markFired: (key) =>
        set((state) => ({
          firedKeys: { ...state.firedKeys, [key]: new Date().toISOString() },
        })),
    }),
    {
      name: "bloom-notifications-v1",
    }
  )
);
