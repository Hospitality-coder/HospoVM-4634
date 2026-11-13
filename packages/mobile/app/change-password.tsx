import { useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import { useQueryClient } from "@tanstack/react-query";
import { orpc, errMessage } from "@/lib/api";
import { signOut } from "@/lib/auth";
import { useMe } from "@/queries/me";
import { useChangePassword } from "@/queries/account";
import { Button, C, ErrorNote, Eyebrow, Field, Input, ScreenHeader, Title, s } from "@/components/ui";

const MIN = 6;

export default function ChangePassword() {
  const me = useMe();
  const forced = !!me.data?.mustChangePassword;
  const qc = useQueryClient();
  const change = useChangePassword();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);

  const submit = () => {
    setError("");
    if (!current) return setError("Enter your current password.");
    if (next.length < MIN) return setError(`Your new password needs at least ${MIN} characters.`);
    if (next !== confirm) return setError("The two new passwords don't match.");
    if (next === current) return setError("Choose a password that's different from your current one.");
    change.mutate(
      { currentPassword: current, newPassword: next },
      {
        onSuccess: async () => {
          await qc.invalidateQueries({ queryKey: orpc.me.key() });
          setDone(true);
          if (forced) router.replace("/");
        },
        onError: (e) => setError(errMessage(e)),
      },
    );
  };

  return (
    <SafeAreaView edges={["top", "left", "right"]} style={{ flex: 1, backgroundColor: C.background }}>
      {!forced ? <ScreenHeader title="Change password" eyebrow="My account" /> : null}
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"} keyboardVerticalOffset={0}>
        <ScrollView contentContainerStyle={{ padding: 20, gap: 16, paddingBottom: 48 }} keyboardShouldPersistTaps="handled">
          {forced ? (
            <View style={{ gap: 6, marginTop: 12 }}>
              <Eyebrow>Welcome, {me.data?.name.split(" ")[0]}</Eyebrow>
              <Title>Set your own password</Title>
              <Text style={[s.body, { color: C.mutedForeground }]}>
                You signed in with a temporary password from your administrator. Choose your own before you carry on.
              </Text>
            </View>
          ) : null}

          {done && !forced ? (
            <View style={{ backgroundColor: "#DCEAE3", borderRadius: 12, padding: 14 }}>
              <Text style={[s.body, { color: C.jade }]}>Password changed. Use your new password next time you sign in.</Text>
            </View>
          ) : null}
          {error ? <ErrorNote message={error} /> : null}

          <Field label={forced ? "Temporary password" : "Current password"}>
            <Input accessibilityLabel={forced ? "Temporary password" : "Current password"} value={current} onChangeText={setCurrent} secureTextEntry autoCapitalize="none" autoComplete="current-password" textContentType="password" />
          </Field>
          <Field label="New password" hint={`At least ${MIN} characters.`}>
            <Input accessibilityLabel="New password" value={next} onChangeText={setNext} secureTextEntry autoCapitalize="none" autoComplete="new-password" textContentType="newPassword" />
          </Field>
          <Field label="New password again">
            <Input accessibilityLabel="New password again" value={confirm} onChangeText={setConfirm} secureTextEntry autoCapitalize="none" autoComplete="new-password" textContentType="newPassword" onSubmitEditing={submit} returnKeyType="done" />
          </Field>
          <Button onPress={submit} loading={change.isPending}>
            {change.isPending ? "Saving…" : "Save new password"}
          </Button>
          {forced ? (
            <Button variant="ghost" onPress={() => signOut()}>
              Sign out
            </Button>
          ) : null}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
