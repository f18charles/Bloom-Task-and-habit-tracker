import { useCallback, useEffect, useState } from "react";
import { format } from "date-fns";
import { useAuthStore } from "../store/useAuthStore.ts";
import { useTaskStore } from "../store/useTaskStore.ts";
import { useHabitStore } from "../store/useHabitStore.ts";
import { useEventStore } from "../store/useEventStore.ts";
import { useToastStore } from "../store/useToastStore.ts";
import {
  NotificationCategory,
  useNotificationStore,
} from "../store/useNotificationStore.ts";

export type BrowserPermissionState = "granted" | "denied" | "default" | "unsupported";

function getBrowserPermission(): BrowserPermissionState {
  if (typeof window === "undefined" || !("Notification" in window)) {
    return "unsupported";
  }
  return Notification.permission as BrowserPermissionState;
}

export const useNotifications = (enableScheduler = false) => {
  const user = useAuthStore((s) => s.user);
  const tasks = useTaskStore((s) => s.tasks);
  const fetchTasks = useTaskStore((s) => s.fetchTasks);
  const habits = useHabitStore((s) => s.habits);
  const fetchHabits = useHabitStore((s) => s.fetchHabits);
  const events = useEventStore((s) => s.events);
  const fetchEvents = useEventStore((s) => s.fetchEvents);

  const preferences = useNotificationStore((s) => s.preferences);
  const addNotification = useNotificationStore((s) => s.addNotification);

  const [permissionStatus, setPermissionStatus] = useState<BrowserPermissionState>(
    getBrowserPermission
  );

  const sendBrowserNotification = useCallback(
    (title: string, body: string) => {
      try {
        if (
          preferences.browserPush &&
          "Notification" in window &&
          Notification.permission === "granted"
        ) {
          new Notification(title, {
            body,
            icon: "/vite.svg",
          });
        }
      } catch {
        // Ignore browser notification restrictions inside iframe
      }
    },
    [preferences.browserPush]
  );

  const emitReminder = useCallback(
    (params: {
      title: string;
      body: string;
      category: NotificationCategory;
      href?: string;
      dedupeKey?: string;
    }) => {
      const created = addNotification(params);
      if (!created) return;
      useToastStore.getState().addToast(`${params.title}: ${params.body}`, "info");
      sendBrowserNotification(params.title, params.body);
    },
    [addNotification, sendBrowserNotification]
  );

  const requestPermission = useCallback(async (): Promise<BrowserPermissionState> => {
    if (typeof window === "undefined" || !("Notification" in window)) {
      setPermissionStatus("unsupported");
      return "unsupported";
    }
    try {
      const res = await Promise.resolve(Notification.requestPermission());
      const next = res as BrowserPermissionState;
      setPermissionStatus(next);
      return next;
    } catch {
      const curr = getBrowserPermission();
      setPermissionStatus(curr);
      return curr;
    }
  }, []);

  const sendTestNotification = useCallback(async () => {
    const perm = await requestPermission();
    const title = "Bloom Reminders Active";
    const body =
      perm === "granted"
        ? "Notifications are enabled in-app and in your browser."
        : "In-app reminders are active. (Browser popups may be blocked in preview.)";

    addNotification({
      title,
      body,
      category: "system",
      href: "/settings",
    });
    useToastStore.getState().addToast(`${title} — ${body}`, "success");
    if (perm === "granted") {
      sendBrowserNotification(title, body);
    }
    return perm;
  }, [addNotification, requestPermission, sendBrowserNotification]);

  // Seed data once on login if scheduler is mounted at app level
  useEffect(() => {
    if (!enableScheduler || !user) return;
    if (tasks.length === 0) fetchTasks();
    if (habits.length === 0) fetchHabits();
    if (events.length === 0) fetchEvents();
    // Only run on user/enableScheduler change
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enableScheduler, user?.id]);

  // Periodic reminder evaluation loop
  useEffect(() => {
    if (!enableScheduler || !user || !preferences.enabled) return;

    const evaluate = () => {
      const now = new Date();
      const nowMs = now.getTime();
      const todayKey = format(now, "yyyy-MM-dd");

      // 1. Task reminders
      if (preferences.taskReminders) {
        for (const task of tasks) {
          if (task.status === "DONE") continue;

          if (task.reminderAt) {
            const remMs = new Date(task.reminderAt).getTime();
            // Fire if scheduled time reached within the last 24 hours
            if (!Number.isNaN(remMs) && remMs <= nowMs && nowMs - remMs <= 24 * 60 * 60 * 1000) {
              emitReminder({
                title: "Task Reminder",
                body: task.title,
                category: "task",
                href: "/kanban",
                dedupeKey: `task-rem:${task.id}:${task.reminderAt}`,
              });
            }
          } else if (task.dueDate) {
            const due = new Date(task.dueDate);
            if (!Number.isNaN(due.getTime()) && format(due, "yyyy-MM-dd") === todayKey && now.getHours() >= 9) {
              emitReminder({
                title: "Task Due Today",
                body: task.title,
                category: "task",
                href: "/kanban",
                dedupeKey: `task-due:${task.id}:${todayKey}`,
              });
            }
          }
        }
      }

      // 2. Habit reminders
      if (preferences.habitReminders) {
        for (const habit of habits) {
          const doneToday = habit.logs?.some(
            (l) => format(new Date(l.completedAt), "yyyy-MM-dd") === todayKey
          );
          if (doneToday) continue;

          if (habit.reminderTime) {
            const match = habit.reminderTime.trim().match(/^(\d{1,2}):(\d{2})$/);
            if (match) {
              const target = new Date(now);
              target.setHours(Number(match[1]), Number(match[2]), 0, 0);
              if (nowMs >= target.getTime()) {
                emitReminder({
                  title: "Habit Reminder",
                  body: `Time for "${habit.title}"`,
                  category: "habit",
                  href: "/habits",
                  dedupeKey: `habit:${habit.id}:${todayKey}:${habit.reminderTime}`,
                });
              }
            }
          }
        }
      }

      // 3. Calendar event alerts
      if (preferences.eventReminders) {
        const leadMs = preferences.eventLeadMinutes * 60 * 1000;
        for (const event of events) {
          const startMs = new Date(event.startTime).getTime();
          if (Number.isNaN(startMs)) continue;
          const fireMs = startMs - leadMs;
          // Fire if within lead window and event hasn't ended/passed by more than 15m
          if (nowMs >= fireMs && nowMs <= startMs + 15 * 60 * 1000) {
            emitReminder({
              title: event.title,
              body:
                preferences.eventLeadMinutes === 0
                  ? "Starting now"
                  : `Starting in ${preferences.eventLeadMinutes} min`,
              category: "event",
              href: "/calendar",
              dedupeKey: `event:${event.id}:${event.startTime}:${preferences.eventLeadMinutes}`,
            });
          }
        }
      }
    };

    evaluate();
    const timer = window.setInterval(evaluate, 30_000);
    return () => window.clearInterval(timer);
  }, [
    enableScheduler,
    user,
    preferences.enabled,
    preferences.taskReminders,
    preferences.habitReminders,
    preferences.eventReminders,
    preferences.eventLeadMinutes,
    tasks,
    habits,
    events,
    emitReminder,
  ]);

  return {
    permissionStatus,
    requestPermission,
    sendNotification: sendBrowserNotification,
    sendTestNotification,
  };
};
