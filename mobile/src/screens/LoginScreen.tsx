import React, { useEffect, useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Feather, MaterialCommunityIcons } from "@expo/vector-icons";
import { useAuth } from "../auth/AuthContext";
import { mobileApi, errorMessage } from "../api/client";
import { colors, radii, shadow } from "../theme";
import { Avatar, Button, ErrorBanner, Input, Label, Text } from "../ui";

type Mode = "login" | "register" | "forgot";

export default function LoginScreen() {
  const {
    login,
    register,
    loginWithBiometrics,
    forgetBiometricAccount,
    biometricCapability,
    biometricSettings,
  } = useAuth();

  const [mode, setMode] = useState<Mode>("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [bioBusy, setBioBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const canBiometricSignIn =
    mode === "login" &&
    biometricCapability.available &&
    biometricSettings.enabled &&
    biometricSettings.hasVaultToken &&
    Boolean(biometricSettings.savedUser);

  useEffect(() => {
    if (biometricSettings.savedUser?.email && !email) {
      setEmail(biometricSettings.savedUser.email);
    }
  }, [biometricSettings.savedUser, email]);

  const isLogin = mode === "login";

  const handleBiometricLogin = async () => {
    if (bioBusy || busy) return;
    setError(null);
    setNotice(null);
    setBioBusy(true);
    try {
      const res = await loginWithBiometrics();
      if (!res.ok && !res.cancelled && res.error) {
        setError(res.error);
      }
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBioBusy(false);
    }
  };

  const submit = async () => {
    setError(null);
    setNotice(null);
    if (mode === "forgot") {
      if (!email.trim()) return setError("Enter the email for your account.");
      setBusy(true);
      try {
        const res = await mobileApi.post("/auth/forgot-password", { email: email.trim() });
        setNotice(
          res.data?.message || "If that email is registered, we've sent a link to reset your password."
        );
      } catch (e) {
        setError(errorMessage(e));
      } finally {
        setBusy(false);
      }
      return;
    }

    if (!email.trim() || !password) return setError("Enter your email and password.");
    if (mode === "register") {
      if (!name.trim()) return setError("Enter a display name.");
      if (password.length < 6) return setError("Password must be at least 6 characters.");
    }
    setBusy(true);
    try {
      if (isLogin) await login(email, password);
      else await register(name, email, password);
    } catch (e) {
      setError(errorMessage(e));
      setBusy(false);
    }
  };

  const switchMode = (next: Mode) => {
    setMode(next);
    setShowPassword(false);
    setError(null);
    setNotice(null);
  };

  return (
    <SafeAreaView style={s.safe}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView contentContainerStyle={s.body} keyboardShouldPersistTaps="handled">
          <View style={s.brand}>
            <View style={s.logoTile}>
              <MaterialCommunityIcons name="flower" size={30} color={colors.white} />
            </View>
            <Text weight="black" style={s.brandTitle}>
              Bloom
            </Text>
            <Text style={s.brandSub}>
              {mode === "forgot"
                ? "Recover your account"
                : isLogin
                  ? "Welcome back!"
                  : "Join our community"}
            </Text>
          </View>

          <View style={s.card}>
            {canBiometricSignIn && biometricSettings.savedUser ? (
              <View style={s.bioBox}>
                <View style={s.bioUserRow}>
                  <Avatar name={biometricSettings.savedUser.displayName} size={38} />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text weight="bold" numberOfLines={1} style={s.bioName}>
                      {biometricSettings.savedUser.displayName}
                    </Text>
                    <Text numberOfLines={1} style={s.bioEmail}>
                      {biometricSettings.savedUser.email}
                    </Text>
                  </View>
                  <TouchableOpacity onPress={forgetBiometricAccount} hitSlop={8}>
                    <Text weight="semibold" style={s.bioForget}>
                      Forget
                    </Text>
                  </TouchableOpacity>
                </View>

                <Button
                  label={`Sign in with ${biometricCapability.label}`}
                  variant="secondary"
                  onPress={handleBiometricLogin}
                  busy={bioBusy}
                  icon={
                    <MaterialCommunityIcons
                      name={biometricCapability.icon}
                      size={18}
                      color={colors.darkGreen}
                    />
                  }
                />

                <View style={s.orRow}>
                  <View style={s.orLine} />
                  <Text weight="semibold" style={s.orText}>
                    OR USE PASSWORD
                  </Text>
                  <View style={s.orLine} />
                </View>
              </View>
            ) : null}

            {notice ? (
              <View style={s.notice}>
                <Feather name="check-circle" size={16} color={colors.green} />
                <Text style={s.noticeText}>{notice}</Text>
              </View>
            ) : null}
            {error ? <ErrorBanner message={error} /> : null}

            <View style={{ gap: 15, marginTop: notice || error ? 14 : 0 }}>
              {mode === "register" ? (
                <View>
                  <Label>Display Name</Label>
                  <Input
                    value={name}
                    onChangeText={setName}
                    placeholder="How should we call you?"
                    autoCapitalize="words"
                    textContentType="name"
                  />
                </View>
              ) : null}

              <View>
                <Label>Email</Label>
                <Input
                  value={email}
                  onChangeText={setEmail}
                  placeholder="hello@bloom.com"
                  autoCapitalize="none"
                  autoCorrect={false}
                  keyboardType="email-address"
                  textContentType="emailAddress"
                />
              </View>

              {mode !== "forgot" ? (
                <View>
                  <Label>Password</Label>
                  <View style={s.passwordWrap}>
                    <Input
                      value={password}
                      onChangeText={setPassword}
                      placeholder="••••••••"
                      secureTextEntry={!showPassword}
                      autoCapitalize="none"
                      autoCorrect={false}
                      textContentType={isLogin ? "password" : "newPassword"}
                      onSubmitEditing={submit}
                      style={{ paddingRight: 48 }}
                    />
                    <TouchableOpacity
                      onPress={() => setShowPassword((prev) => !prev)}
                      hitSlop={10}
                      accessibilityRole="button"
                      accessibilityLabel={showPassword ? "Hide password" : "Show password"}
                      style={s.eyeBtn}
                    >
                      <Feather
                        name={showPassword ? "eye-off" : "eye"}
                        size={18}
                        color={colors.slate500}
                      />
                    </TouchableOpacity>
                  </View>
                </View>
              ) : null}

              {isLogin ? (
                <TouchableOpacity onPress={() => switchMode("forgot")} style={{ alignSelf: "flex-end" }}>
                  <Text weight="semibold" style={s.link}>
                    Forgot Password?
                  </Text>
                </TouchableOpacity>
              ) : null}

              <Button
                label={
                  mode === "forgot"
                    ? busy
                      ? "Sending..."
                      : "Send Reset Link"
                    : isLogin
                      ? "Sign In"
                      : "Get Started"
                }
                onPress={submit}
                busy={busy}
                disabled={mode === "forgot" ? !email.trim() : !email.trim() || !password}
                style={{ marginTop: 4 }}
              />

              {mode === "forgot" ? (
                <TouchableOpacity onPress={() => switchMode("login")} style={{ alignItems: "center" }}>
                  <Text weight="semibold" style={s.link}>
                    ← Back to Sign In
                  </Text>
                </TouchableOpacity>
              ) : (
                <TouchableOpacity
                  onPress={() => switchMode(isLogin ? "register" : "login")}
                  style={{ alignItems: "center", marginTop: 4 }}
                >
                  <Text weight="semibold" style={s.link}>
                    {isLogin ? "New here? Create an account" : "Already have an account? Sign in"}
                  </Text>
                </TouchableOpacity>
              )}
            </View>
          </View>

          <Text style={s.footer}>Small steps, big blooms.</Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.primaryLight },
  body: { flexGrow: 1, justifyContent: "center", padding: 20, paddingVertical: 36 },
  brand: { alignItems: "center", marginBottom: 24 },
  logoTile: {
    width: 64,
    height: 64,
    borderRadius: 22,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
    transform: [{ rotate: "3deg" }],
    ...shadow,
  },
  brandTitle: { fontSize: 34, color: colors.text, letterSpacing: -1, marginTop: 14 },
  brandSub: { fontSize: 14, color: colors.subtle, marginTop: 2 },
  card: {
    backgroundColor: colors.card,
    borderRadius: radii.xxl,
    padding: 22,
    borderWidth: 1,
    borderColor: colors.slate100,
    ...shadow,
    shadowOpacity: 0.08,
    shadowRadius: 24,
    elevation: 4,
  },
  bioBox: { gap: 12, marginBottom: 14 },
  bioUserRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: colors.bg,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 10,
  },
  bioName: { fontSize: 14, color: colors.text },
  bioEmail: { fontSize: 11, color: colors.subtle },
  bioForget: { fontSize: 12, color: colors.subtle, paddingHorizontal: 4 },
  orRow: { flexDirection: "row", alignItems: "center", gap: 10, marginTop: 2 },
  orLine: { flex: 1, height: 1, backgroundColor: colors.slate200 },
  orText: { fontSize: 10, color: colors.subtle, letterSpacing: 1 },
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
  link: { color: colors.primary, fontSize: 13 },
  passwordWrap: { position: "relative", justifyContent: "center" },
  eyeBtn: {
    position: "absolute",
    right: 14,
    height: "100%",
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 4,
  },
  footer: { textAlign: "center", color: colors.subtle, fontSize: 12, marginTop: 22 },
});
