import * as Google from "expo-auth-session/providers/google";
import * as WebBrowser from "expo-web-browser";
import { Link } from "expo-router";
import { useEffect, useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { color } from "@/lib/theme";
import { Button, Caption, ErrorNote, Field, Heading, T } from "./ui";

WebBrowser.maybeCompleteAuthSession();

const googleIds = {
  iosClientId: process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID,
  androidClientId: process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID,
  webClientId: process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID,
};
const googleReady = Boolean(Platform.OS === "ios" ? googleIds.iosClientId : googleIds.androidClientId);

function GoogleButton({ onError }: { onError: (m: string) => void }) {
  const { signInWithGoogle } = useAuth();
  const [request, response, prompt] = Google.useIdTokenAuthRequest(googleIds);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (response?.type !== "success") return;
    const idToken = response.params.id_token;
    if (!idToken) return onError("Google didn't return an account. Try again.");
    setBusy(true);
    signInWithGoogle(idToken)
      .catch((e: unknown) => onError(e instanceof ApiError ? e.message : "Google sign in failed."))
      .finally(() => setBusy(false));
  }, [response, signInWithGoogle, onError]);
  return <Button variant="secondary" label="Continue with Google" disabled={!request} busy={busy} onPress={() => void prompt()} />;
}

export function AuthForm({ mode }: { mode: "signin" | "signup" }) {
  const { signIn, signUp } = useAuth();
  const insets = useSafeAreaInsets();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fields, setFields] = useState<Record<string, string>>({});

  async function submit() {
    setBusy(true);
    setError(null);
    setFields({});
    try {
      if (mode === "signin") await signIn(email.trim(), password);
      else await signUp(name.trim(), email.trim(), password);
    } catch (e) {
      if (e instanceof ApiError) {
        setError(e.message);
        setFields(e.fields ?? {});
      } else setError("Something went wrong. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1, backgroundColor: color.bg }}>
      <ScrollView contentContainerStyle={{ padding: 24, paddingTop: insets.top + 48, gap: 24 }} keyboardShouldPersistTaps="handled">
        <Caption>FOLIO</Caption>
        <Heading title={mode === "signin" ? "Welcome back." : "Read the classics."} sub={mode === "signin" ? "Pick up where you left off." : "Free, and yours to keep."} size={30} />
        <View style={{ gap: 14 }}>
          {mode === "signup" && <Field label="Name" value={name} onChangeText={setName} autoComplete="name" textContentType="name" error={fields.name} />}
          <Field label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" autoComplete="email" keyboardType="email-address" textContentType="emailAddress" error={fields.email} />
          <Field
            label="Password"
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            autoComplete={mode === "signin" ? "current-password" : "new-password"}
            textContentType={mode === "signin" ? "password" : "newPassword"}
            error={fields.password}
            help={mode === "signup" ? "At least 8 characters." : undefined}
            onSubmitEditing={() => void submit()}
          />
        </View>
        <ErrorNote message={error} />
        <Button label={mode === "signin" ? "Sign in" : "Create account"} busy={busy} onPress={() => void submit()} />
        {googleReady && <GoogleButton onError={setError} />}
        <T style={{ color: color.muted, textAlign: "center" }}>
          {mode === "signin" ? "New to Folio? " : "Have an account? "}
          <Link href={mode === "signin" ? "/signup" : "/signin"} replace style={{ color: color.white, textDecorationLine: "underline" }}>
            {mode === "signin" ? "Create an account" : "Sign in"}
          </Link>
        </T>
        {mode === "signup" && <Caption style={{ textAlign: "center" }}>Every book on Folio is public domain or openly licensed.</Caption>}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
