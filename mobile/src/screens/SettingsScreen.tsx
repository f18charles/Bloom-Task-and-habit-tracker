import React, { useCallback, useState } from "react";
import {
  Alert,
  Linking,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Switch,
  TouchableOpacity,
  View,
} from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { Feather, MaterialCommunityIcons } from "@expo/vector-icons";
import { api, errorMessage } from "../api/client";
import { useAuth } from "../auth/AuthContext";
import { useSync } from "../offline/SyncContext";
import {
  DEFAULT_NOTIFICATION_PREFERENCES,
  getNotificationPermissionGranted,
  getNotificationPreferences,
  NotificationPreferences,
  requestNotificationPermissions,
  saveNotificationPreferences,
  sendTestNotification,
  syncScheduledNotifications,
} from "../notifications/notificationService";
import {
  fetchCalendarStatusOfflineFirst,
  submitFeedbackOfflineFirst,
} from "../offline/offlineApi";
import { CalendarStatus } from "../types";
import { colors, radii } from "../theme";
import {
  Avatar,
  Button,
  Card,
  Chip,
  Divider,
  ErrorBanner,
  Input,
  Label,
  Screen,
  Text,
} from "../ui";

const CATEGORIES = [
  { label: "General", value: "GENERAL" },
  { label: "Feature", value: "FEATURE" },
  { label: "Bug", value: "BUG" },
  { label: "Improvement", value: "IMPROVEMENT" },
] as const;

type Category = (typeof CATEGORIES)[number]["value"];

export default function SettingsScreen() {
  const {
    user,
    logout,
    biometricCapability,
    biometricSettings,
    enableBiometrics,
    disableBiometrics,
    toggleRequireOnLaunch,
    refreshBiometricState,
  } = useAuth();

  const {
    isOnline,
    pendingCount,
    triggerSync,
    clearLocalCache,
  } = useSync();

  const [calendar, setCalendar] = useState<CalendarStatus>({ connected: false });
  const [refreshing, setRefreshing] = useState(false);
  const [syncingCal, setSyncingCal] = useState(false);
  const [bioBusy, setBioBusy] = useState(false);
  const [notifPrefs, setNotifPrefs] = useState<NotificationPreferences>(
    DEFAULT_NOTIFICATION_PREFERENCES
  );
  const [notifGranted, setNotifGranted] = useState(false);
  const [notifBusy, setNotifBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [category, setCategory] = useState<Category>("GENERAL");
  const [rating, setRating] = useState(0);
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!user) return;
    try {
      setError(null);
      const [calRes, prefs, granted] = await Promise.all([
        fetchCalendarStatusOfflineFirst(user.id),
        getNotificationPreferences(user.id),
        getNotificationPermissionGranted(),
        refreshBiometricState(),
      ]);
      setCalendar(calRes.status);
      setNotifPrefs(prefs);
      setNotifGranted(granted);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setRefreshing(false);
    }
  }, [user, refreshBiometricState]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const toggleBiometricLogin = async (next: boolean) => {
    if (bioBusy) return;
    setBioBusy(true);
    setError(null);
    setNotice(null);
    try {
      if (next) {
        const res = await enableBiometrics(biometricSettings.requireOnLaunch);
        if (res.ok) {
          setNotice(`${biometricCapability.label} login enabled for your account.`);
        } else if (res.error) {
          setError(res.error);
        }
      } else {
        await disableBiometrics();
        setNotice(`${biometricCapability.label} login disabled.`);
      }
    } finally {
      setBioBusy(false);
    }
  };

  const updateNotifPref = async (patch: Partial<NotificationPreferences>) => {
    if (!user || notifBusy) return;
    setNotifBusy(true);
    setError(null);
    setNotice(null);
    try {
      if (patch.enabled) {
        const granted = await requestNotificationPermissions();
        setNotifGranted(granted);
        if (!granted) {
          setError("Notification permission is disabled in your phone Settings.");
          setNotifPrefs(await saveNotificationPreferences(user.id, { enabled: false }));
          return;
        }
      }
      const next = await saveNotificationPreferences(user.id, patch);
      setNotifPrefs(next);
      await syncScheduledNotifications(user.id);
    } finally {
      setNotifBusy(false);
    }
  };

  const handleTestNotification = async () => {
    setError(null);
    setNotice(null);
    const res = await sendTestNotification();
    if (res.ok) {
      setNotifGranted(true);
      setNotice("Test notification sent!");
    } else if (res.error) {
      setError(res.error);
    }
  };

  const handleClearCache = () => {
    const warn =
      pendingCount > 0
        ? "Some recent changes haven't synced yet. Clearing cache will discard them."
        : "This clears cached data stored on your phone and refreshes from the server when online.";

    Alert.alert("Clear Cache?", warn, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Clear Cache",
        style: "destructive",
        onPress: async () => {
          await clearLocalCache(true);
          setNotice("Local cache cleared.");
          if (isOnline) {
            await triggerSync();
          }
        },
      },
    ]);
  };

  const connectCalendar = async () => {
    try {
      const { url } = await api.get<{ url: string }>("/calendar/auth-url");
      await Linking.openURL(url);
      setNotice("Complete the Google sign-in, then come back and refresh.");
    } catch (e) {
      setError(errorMessage(e));
    }
  };

  const syncNow = async () => {
    setSyncingCal(true);
    try {
      await api.post("/calendar/sync");
      await load();
      setNotice("Calendar sync completed.");
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setSyncingCal(false);
    }
  };

  const disconnect = () => {
    Alert.alert("Disconnect Google Calendar?", "Your Bloom data stays intact.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Disconnect",
        style: "destructive",
        onPress: async () => {
          try {
            await api.del("/calendar/disconnect");
            setCalendar({ connected: false });
          } catch (e) {
            setError(errorMessage(e));
          }
        },
      },
    ]);
  };

  const submitFeedback = async () => {
    if (!message.trim() || submitting || !user) return;
    setSubmitting(true);
    setError(null);
    setNotice(null);
    try {
      const { queuedOffline } = await submitFeedbackOfflineFirst(user.id, {
        category,
        rating: rating > 0 ? rating : undefined,
        title: title.trim() || undefined,
        message: message.trim(),
        pageUrl: "/settings",
        extraData: { platform: "android", includeSpecs: true },
      });
      setNotice(
        queuedOffline
          ? "You're offline — feedback saved on your phone and will send automatically once reconnected."
          : "Thank you for your feedback! Your submission has been saved."
      );
      setTitle("");
      setMessage("");
      setRating(0);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Screen title="Settings" subtitle="Account, security, reminders and feedback.">
      <ScrollView
        contentContainerStyle={s.content}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              load();
            }}
            tintColor={colors.primary}
          />
        }
      >
        {error ? <ErrorBanner message={error} onRetry={load} /> : null}
        {notice ? (
          <View style={s.notice}>
            <Feather name="check-circle" size={16} color={colors.green} />
            <Text style={s.noticeText}>{notice}</Text>
          </View>
        ) : null}

        <SectionLabel>ACCOUNT SETTINGS</SectionLabel>
        <Card style={s.accountCard}>
          <View style={s.accountLeft}>
            <Avatar name={user?.displayName || "U"} size={52} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text weight="bold" numberOfLines={1} style={s.accountName}>
                {user?.displayName}
              </Text>
              <Text numberOfLines={1} style={s.accountEmail}>
                {user?.email}
              </Text>
            </View>
          </View>
          <View style={{ flexDirection: "row", gap: 10 }}>
            <TouchableOpacity
              onPress={handleClearCache}
              style={s.clearCacheBtn}
              accessibilityRole="button"
            >
              <Feather name="trash-2" size={14} color={colors.slate600} />
              <Text weight="semibold" style={s.clearCacheText}>Clear Cache</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={logout}
              style={[s.signOut, { flex: 1 }]}
              accessibilityRole="button"
            >
              <Feather name="log-out" size={15} color={colors.danger} />
              <Text weight="bold" style={s.signOutText}>Sign Out</Text>
            </TouchableOpacity>
          </View>
        </Card>

        <SectionLabel>SECURITY & BIOMETRICS</SectionLabel>
        <Card style={{ gap: 14 }}>
          <View style={s.integrationRow}>
            <View
              style={[
                s.integrationIcon,
                {
                  backgroundColor: biometricSettings.enabled
                    ? colors.greenLight
                    : colors.slate100,
                },
              ]}
            >
              <MaterialCommunityIcons
                name={biometricCapability.icon}
                size={22}
                color={biometricSettings.enabled ? colors.green : colors.slate500}
              />
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text weight="bold" style={s.integrationTitle}>
                {biometricCapability.label} Login
              </Text>
              <Text style={s.integrationSub}>
                {!biometricCapability.hasHardware
                  ? "Biometric hardware not detected on this device"
                  : !biometricCapability.isEnrolled
                    ? `Set up ${biometricCapability.label.toLowerCase()} in phone Settings first`
                    : biometricSettings.enabled
                      ? "Active · sign in and unlock with biometrics"
                      : `Use ${biometricCapability.label} to sign in quickly`}
              </Text>
            </View>
            <Switch
              value={biometricSettings.enabled}
              onValueChange={toggleBiometricLogin}
              disabled={!biometricCapability.available || bioBusy}
              trackColor={{ true: colors.green, false: colors.slate200 }}
              thumbColor={colors.white}
            />
          </View>

          {biometricSettings.enabled && biometricCapability.available ? (
            <>
              <Divider />
              <View style={s.integrationRow}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text weight="semibold" style={s.subToggleTitle}>
                    Lock App on Launch
                  </Text>
                  <Text style={s.integrationSub}>
                    Require {biometricCapability.label} when opening or returning to Bloom
                  </Text>
                </View>
                <Switch
                  value={biometricSettings.requireOnLaunch}
                  onValueChange={toggleRequireOnLaunch}
                  trackColor={{ true: colors.green, false: colors.slate200 }}
                  thumbColor={colors.white}
                />
              </View>
            </>
          ) : null}
        </Card>

        <SectionLabel>NOTIFICATIONS & REMINDERS</SectionLabel>
        <Card style={{ gap: 14 }}>
          <View style={s.integrationRow}>
            <View
              style={[
                s.integrationIcon,
                {
                  backgroundColor:
                    notifPrefs.enabled && notifGranted ? colors.primaryLight : colors.slate100,
                },
              ]}
            >
              <Feather
                name="bell"
                size={20}
                color={notifPrefs.enabled && notifGranted ? colors.primary : colors.slate500}
              />
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text weight="bold" style={s.integrationTitle}>
                Push Reminders
              </Text>
              <Text style={s.integrationSub}>
                {!notifPrefs.enabled
                  ? "Reminders are paused"
                  : notifGranted
                    ? "Active for tasks, habits & events"
                    : "Tap switch to allow notifications"}
              </Text>
            </View>
            <Switch
              value={notifPrefs.enabled && notifGranted}
              onValueChange={(next) => updateNotifPref({ enabled: next })}
              disabled={notifBusy}
              trackColor={{ true: colors.primary, false: colors.slate200 }}
              thumbColor={colors.white}
            />
          </View>

          {notifPrefs.enabled ? (
            <>
              <Divider />
              <View style={s.integrationRow}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text weight="semibold" style={s.subToggleTitle}>Task Reminders</Text>
                  <Text style={s.integrationSub}>Alert at scheduled time or due date morning</Text>
                </View>
                <Switch
                  value={notifPrefs.taskReminders}
                  onValueChange={(v) => updateNotifPref({ taskReminders: v })}
                  trackColor={{ true: colors.primary, false: colors.slate200 }}
                  thumbColor={colors.white}
                />
              </View>

              <View style={s.integrationRow}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text weight="semibold" style={s.subToggleTitle}>Habit Nudges</Text>
                  <Text style={s.integrationSub}>Daily reminders for your active habits</Text>
                </View>
                <Switch
                  value={notifPrefs.habitReminders}
                  onValueChange={(v) => updateNotifPref({ habitReminders: v })}
                  trackColor={{ true: colors.primary, false: colors.slate200 }}
                  thumbColor={colors.white}
                />
              </View>

              <View style={s.integrationRow}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text weight="semibold" style={s.subToggleTitle}>Event Alerts</Text>
                  <Text style={s.integrationSub}>Notify before upcoming calendar events</Text>
                </View>
                <Switch
                  value={notifPrefs.eventReminders}
                  onValueChange={(v) => updateNotifPref({ eventReminders: v })}
                  trackColor={{ true: colors.primary, false: colors.slate200 }}
                  thumbColor={colors.white}
                />
              </View>

              {notifPrefs.eventReminders ? (
                <View style={{ gap: 6 }}>
                  <Label>Event Lead Time</Label>
                  <View style={s.chipRow}>
                    {(
                      [
                        { label: "At time", value: 0 },
                        { label: "15m before", value: 15 },
                        { label: "30m before", value: 30 },
                      ] as const
                    ).map((opt) => (
                      <Chip
                        key={opt.value}
                        label={opt.label}
                        selected={notifPrefs.eventLeadMinutes === opt.value}
                        onPress={() => updateNotifPref({ eventLeadMinutes: opt.value })}
                      />
                    ))}
                  </View>
                </View>
              ) : null}

              <Button
                label="Send Test Notification"
                small
                variant="outline"
                onPress={handleTestNotification}
                icon={<Feather name="bell" size={14} color={colors.primary} />}
              />
            </>
          ) : null}
        </Card>

        <SectionLabel>CONNECTED ACCOUNTS</SectionLabel>
        <Card style={{ gap: 14 }}>
          <View style={s.integrationRow}>
            <View
              style={[
                s.integrationIcon,
                { backgroundColor: calendar.connected ? colors.primaryLight : colors.slate100 },
              ]}
            >
              <MaterialCommunityIcons
                name="calendar-month"
                size={22}
                color={calendar.connected ? colors.primary : colors.slate400}
              />
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text weight="bold" style={s.integrationTitle}>Google Calendar</Text>
              <Text style={[s.integrationSub, calendar.connected && { color: colors.green }]}>
                {calendar.connected
                  ? `Connected${calendar.lastSyncedAt ? ` · synced ${new Date(calendar.lastSyncedAt).toLocaleDateString()}` : ""}`
                  : "Not connected"}
              </Text>
            </View>
          </View>

          {calendar.connected ? (
            <View style={{ flexDirection: "row", gap: 9 }}>
              <Button
                label="Sync Now"
                small
                onPress={syncNow}
                busy={syncingCal}
                icon={<Feather name="refresh-cw" size={14} color={colors.white} />}
                style={{ flex: 1 }}
              />
              <Button label="Disconnect" small variant="danger" onPress={disconnect} style={{ flex: 1 }} />
            </View>
          ) : (
            <Button
              label="Connect Google Calendar"
              onPress={connectCalendar}
              icon={<Feather name="link" size={15} color={colors.white} />}
            />
          )}
        </Card>

        <SectionLabel>FEEDBACK</SectionLabel>
        <Card style={{ gap: 15 }}>
          <View>
            <Label>Category</Label>
            <View style={s.chipRow}>
              {CATEGORIES.map((c) => (
                <Chip
                  key={c.value}
                  label={c.label}
                  selected={category === c.value}
                  onPress={() => setCategory(c.value)}
                />
              ))}
            </View>
          </View>

          <View>
            <Label>How is Bloom feeling?</Label>
            <View style={{ flexDirection: "row", gap: 8 }}>
              {[1, 2, 3, 4, 5].map((n) => (
                <TouchableOpacity key={n} onPress={() => setRating(n)} hitSlop={6}>
                  <MaterialCommunityIcons
                    name={n <= rating ? "star" : "star-outline"}
                    size={26}
                    color={n <= rating ? "#f59e0b" : colors.slate300}
                  />
                </TouchableOpacity>
              ))}
            </View>
          </View>

          <View>
            <Label>Title (optional)</Label>
            <Input value={title} onChangeText={setTitle} placeholder="A short summary" />
          </View>

          <View>
            <Label>Message</Label>
            <Input
              value={message}
              onChangeText={setMessage}
              placeholder="Tell us what's working or what we can improve..."
              multiline
              style={{ minHeight: 92, textAlignVertical: "top" }}
            />
          </View>

          <Button
            label="Submit Feedback"
            onPress={submitFeedback}
            busy={submitting}
            disabled={!message.trim()}
            icon={<Feather name="send" size={15} color={colors.white} />}
          />
        </Card>

        <SectionLabel>ABOUT</SectionLabel>
        <Card style={s.aboutCard}>
          <View style={s.aboutLogo}>
            <MaterialCommunityIcons name="flower" size={22} color={colors.darkGreen} />
          </View>
          <View style={{ flex: 1 }}>
            <Text weight="bold" style={s.integrationTitle}>Bloom Productivity</Text>
            <Text style={s.integrationSub}>Version 1.0.0 · Offline-Ready Mobile Edition</Text>
          </View>
        </Card>
      </ScrollView>
    </Screen>
  );
}

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <Text weight="bold" style={s.sectionLabel}>
      {children}
    </Text>
  );
}

const s = StyleSheet.create({
  content: { padding: 16, paddingBottom: 30, gap: 12 },
  notice: {
    backgroundColor: colors.greenLight,
    borderColor: colors.greenSoft,
    borderWidth: 1,
    borderRadius: radii.lg,
    padding: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  noticeText: { color: colors.darkGreen, fontSize: 13, flex: 1 },
  sectionLabel: { fontSize: 13, color: colors.slate800, marginTop: 8, marginLeft: 2 },
  accountCard: { gap: 15 },
  accountLeft: { flexDirection: "row", alignItems: "center", gap: 13 },
  accountName: { fontSize: 17, color: colors.text },
  accountEmail: { fontSize: 12, color: colors.subtle, marginTop: 2 },
  signOut: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
    backgroundColor: colors.dangerBg,
    borderRadius: radii.md,
    paddingVertical: 10,
  },
  signOutText: { color: colors.danger, fontSize: 13 },
  clearCacheBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    backgroundColor: colors.slate100,
    borderRadius: radii.md,
    paddingVertical: 10,
    paddingHorizontal: 14,
  },
  clearCacheText: { color: colors.slate600, fontSize: 13 },
  integrationRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  integrationIcon: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  integrationTitle: { fontSize: 15, color: colors.text },
  subToggleTitle: { fontSize: 14, color: colors.text },
  integrationSub: { fontSize: 12, color: colors.subtle, marginTop: 2 },
  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: 7 },
  aboutCard: { flexDirection: "row", alignItems: "center", gap: 12 },
  aboutLogo: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: colors.green,
    alignItems: "center",
    justifyContent: "center",
  },
});
