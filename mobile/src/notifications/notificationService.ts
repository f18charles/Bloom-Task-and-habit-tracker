import { Platform } from "react-native";
import * as Notifications from "expo-notifications";
import { getCachedEvents, getCachedHabits, getCachedTasks, getKv, setKv } from "../offline/localDb";

export const BLOOM_REMINDER_CHANNEL_ID = "bloom-reminders";

export interface NotificationPreferences {
  enabled: boolean;
  taskReminders: boolean;
  habitReminders: boolean;
  eventReminders: boolean;
  eventLeadMinutes: 0 | 15 | 30;
}

export const DEFAULT_NOTIFICATION_PREFERENCES: NotificationPreferences = {
  enabled: true,
  taskReminders: true,
  habitReminders: true,
  eventReminders: true,
  eventLeadMinutes: 15,
};

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
  }),
});

let channelInitialized = false;

export async function ensureNotificationChannel(): Promise<void> {
  if (Platform.OS !== "android" || channelInitialized) return;
  try {
    await Notifications.setNotificationChannelAsync(BLOOM_REMINDER_CHANNEL_ID, {
      name: "Bloom Reminders",
      importance: Notifications.AndroidImportance.HIGH,
      vibrationPattern: [0, 200, 150, 200],
      lightColor: "#f472b6",
      sound: "default",
    });
    channelInitialized = true;
  } catch {
    // Ignore channel setup errors on unsupported runtimes
  }
}

export async function getNotificationPreferences(
  userId: string
): Promise<NotificationPreferences> {
  const saved = await getKv<Partial<NotificationPreferences>>(`notif_prefs:${userId}`);
  return {
    ...DEFAULT_NOTIFICATION_PREFERENCES,
    ...(saved ?? {}),
  };
}

export async function saveNotificationPreferences(
  userId: string,
  patch: Partial<NotificationPreferences>
): Promise<NotificationPreferences> {
  const current = await getNotificationPreferences(userId);
  const next: NotificationPreferences = { ...current, ...patch };
  await setKv(`notif_prefs:${userId}`, next);
  return next;
}

export async function getNotificationPermissionGranted(): Promise<boolean> {
  try {
    const perms = await Notifications.getPermissionsAsync();
    return Boolean(perms.granted || perms.status === "granted");
  } catch {
    return false;
  }
}

export async function requestNotificationPermissions(): Promise<boolean> {
  try {
    await ensureNotificationChannel();
    const current = await Notifications.getPermissionsAsync();
    if (current.granted || current.status === "granted") {
      return true;
    }
    const asked = await Notifications.requestPermissionsAsync();
    return Boolean(asked.granted || asked.status === "granted");
  } catch {
    return false;
  }
}

export async function cancelAllScheduledNotifications(): Promise<void> {
  try {
    await Notifications.cancelAllScheduledNotificationsAsync();
  } catch {
    // Ignore in environments where native scheduler is unavailable
  }
}

function parseTimeHHMM(raw?: string | null): { hour: number; minute: number } | null {
  if (!raw) return null;
  const match = raw.trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return null;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (Number.isNaN(hour) || Number.isNaN(minute) || hour < 0 || hour > 23 || minute < 0 || minute > 59) {
    return null;
  }
  return { hour, minute };
}

export async function syncScheduledNotifications(userId: string): Promise<void> {
  try {
    const prefs = await getNotificationPreferences(userId);
    const granted = await getNotificationPermissionGranted();

    await cancelAllScheduledNotifications();

    if (!prefs.enabled || !granted) {
      return;
    }

    await ensureNotificationChannel();

    const [tasks, habits, events] = await Promise.all([
      getCachedTasks(userId),
      getCachedHabits(userId),
      getCachedEvents(userId),
    ]);

    const nowMs = Date.now();
    const minTriggerMs = nowMs + 5_000;
    const maxHorizonMs = nowMs + 30 * 24 * 60 * 60 * 1000;
    let scheduledCount = 0;
    const MAX_SCHEDULED = 45;

    // 1. Task reminders (explicit reminderAt or 09:00 on dueDate)
    if (prefs.taskReminders) {
      for (const task of tasks) {
        if (scheduledCount >= MAX_SCHEDULED) break;
        if (task.status === "DONE") continue;

        let triggerDate: Date | null = null;
        let body = task.title;

        if (task.reminderAt) {
          const parsed = new Date(task.reminderAt);
          if (!Number.isNaN(parsed.getTime()) && parsed.getTime() > minTriggerMs && parsed.getTime() < maxHorizonMs) {
            triggerDate = parsed;
            body = `Reminder: ${task.title}`;
          }
        } else if (task.dueDate) {
          const due = new Date(task.dueDate);
          if (!Number.isNaN(due.getTime())) {
            const morningDue = new Date(due.getFullYear(), due.getMonth(), due.getDate(), 9, 0, 0);
            if (morningDue.getTime() > minTriggerMs && morningDue.getTime() < maxHorizonMs) {
              triggerDate = morningDue;
              body = `Due today: ${task.title}`;
            }
          }
        }

        if (triggerDate) {
          await Notifications.scheduleNotificationAsync({
            content: {
              title: "Bloom Task Reminder",
              body,
              data: { type: "task", id: task.id },
              sound: "default",
            },
            trigger: {
              type: Notifications.SchedulableTriggerInputTypes.DATE,
              date: triggerDate,
              channelId: BLOOM_REMINDER_CHANNEL_ID,
            },
          });
          scheduledCount++;
        }
      }
    }

    // 2. Habit daily reminders
    if (prefs.habitReminders && habits.length > 0) {
      let scheduledHabitExplicit = false;
      for (const habit of habits) {
        if (scheduledCount >= MAX_SCHEDULED) break;
        const parsed = parseTimeHHMM(habit.reminderTime);
        if (!parsed) continue;
        scheduledHabitExplicit = true;
        await Notifications.scheduleNotificationAsync({
          content: {
            title: "Daily Habit Reminder",
            body: `Time for "${habit.title}"`,
            data: { type: "habit", id: habit.id },
            sound: "default",
          },
          trigger: {
            type: Notifications.SchedulableTriggerInputTypes.DAILY,
            hour: parsed.hour,
            minute: parsed.minute,
            channelId: BLOOM_REMINDER_CHANNEL_ID,
          },
        });
        scheduledCount++;
      }

      if (!scheduledHabitExplicit && scheduledCount < MAX_SCHEDULED) {
        await Notifications.scheduleNotificationAsync({
          content: {
            title: "Daily Habits Check-in",
            body: `You have ${habits.length} ${habits.length === 1 ? "habit" : "habits"} waiting to bloom today.`,
            data: { type: "habit" },
            sound: "default",
          },
          trigger: {
            type: Notifications.SchedulableTriggerInputTypes.DAILY,
            hour: 9,
            minute: 0,
            channelId: BLOOM_REMINDER_CHANNEL_ID,
          },
        });
        scheduledCount++;
      }
    }

    // 3. Calendar event reminders
    if (prefs.eventReminders) {
      const leadMs = prefs.eventLeadMinutes * 60 * 1000;
      for (const event of events) {
        if (scheduledCount >= MAX_SCHEDULED) break;
        const start = new Date(event.startTime);
        if (Number.isNaN(start.getTime())) continue;
        const fireAtMs = start.getTime() - leadMs;
        if (fireAtMs <= minTriggerMs || fireAtMs >= maxHorizonMs) continue;

        const leadText =
          prefs.eventLeadMinutes === 0
            ? "Starting now"
            : `Starting in ${prefs.eventLeadMinutes} min`;

        await Notifications.scheduleNotificationAsync({
          content: {
            title: event.title,
            body: leadText,
            data: { type: "event", id: event.id },
            sound: "default",
          },
          trigger: {
            type: Notifications.SchedulableTriggerInputTypes.DATE,
            date: new Date(fireAtMs),
            channelId: BLOOM_REMINDER_CHANNEL_ID,
          },
        });
        scheduledCount++;
      }
    }
  } catch {
    // Non-fatal in case device/runtime restricts notifications
  }
}

export async function sendTestNotification(): Promise<{ ok: boolean; error?: string }> {
  const granted = await requestNotificationPermissions();
  if (!granted) {
    return {
      ok: false,
      error: "Notification permission was denied. Enable notifications in your phone Settings.",
    };
  }
  await ensureNotificationChannel();
  await Notifications.scheduleNotificationAsync({
    content: {
      title: "Bloom Reminders Active",
      body: "You'll receive timely nudges for your tasks, habits, and events.",
      sound: "default",
    },
    trigger: null,
  });
  return { ok: true };
}
