import { useRef, useState } from "react";
import { KeyboardAvoidingView, Linking, Platform, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Image } from "expo-image";
import { StatusBar } from "expo-status-bar";
import { Ionicons } from "@expo/vector-icons";
import { signIn } from "@/lib/auth";
import { API_URL } from "@/lib/api";
import { Fonts } from "@/constants/theme";
import { Button, C, ErrorNote, Field, Input, Reveal, s } from "@/components/ui";

export default function Login() {
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const pwRef = useRef<TextInput>(null);

  const submit = async () => {
    if (!name.trim() || !password) {
      setError("Enter your full name and password.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await signIn(name, password);
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  };

  return (
    <SafeAreaView edges={["top", "left", "right"]} style={{ flex: 1, backgroundColor: C.ink }}>
      <StatusBar style="light" />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"} keyboardVerticalOffset={0}>
        <ScrollView contentContainerStyle={{ flexGrow: 1 }} keyboardShouldPersistTaps="handled" bounces={false}>
          <View style={{ alignItems: "center", paddingTop: 36, paddingBottom: 30, paddingHorizontal: 24 }}>
            <Reveal>
              <Image source={require("@/assets/emblem.png")} style={{ width: 92, height: 91 }} contentFit="contain" accessibilityLabel="Oriental Teahouse Group emblem" />
            </Reveal>
            <Reveal i={1} style={{ alignItems: "center" }}>
              <Text style={{ fontFamily: Fonts.sansSemi, fontSize: 10.5, letterSpacing: 2.4, color: C.gold, textTransform: "uppercase", marginTop: 18 }}>
                Oriental Teahouse Group
              </Text>
              <Text style={{ fontFamily: Fonts.display, fontSize: 40, lineHeight: 44, color: C.paper, marginTop: 6 }}>OT Group</Text>
              <Text style={[s.body, { color: "#B9AC9B", textAlign: "center", marginTop: 6, maxWidth: 280 }]}>
                Your shifts, team chat and daily checklists — in your pocket.
              </Text>
            </Reveal>
          </View>

          <Reveal i={2} style={{ flex: 1 }}>
            <View style={{ flex: 1, backgroundColor: C.background, borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 24, paddingBottom: 40, gap: 16 }}>
              <View>
                <Text style={{ fontFamily: Fonts.display, fontSize: 28, color: C.foreground }}>Sign in</Text>
                <Text style={s.hint}>Use the same details as the OT Group website.</Text>
              </View>

              {error ? <ErrorNote message={error} /> : null}

              <Field label="Full legal name" hint="Exactly as your administrator entered it — capitals don't matter.">
                <Input
                  accessibilityLabel="Full legal name"
                  value={name}
                  onChangeText={setName}
                  placeholder="e.g. Jamie Lee Chen"
                  autoCapitalize="words"
                  autoCorrect={false}
                  autoComplete="name"
                  textContentType="name"
                  returnKeyType="next"
                  onSubmitEditing={() => pwRef.current?.focus()}
                  editable={!busy}
                />
              </Field>

              <Field label="Password">
                <View>
                  <Input
                    ref={pwRef}
                    accessibilityLabel="Password"
                    value={password}
                    onChangeText={setPassword}
                    placeholder="Your password"
                    secureTextEntry={!show}
                    autoCapitalize="none"
                    autoCorrect={false}
                    autoComplete="password"
                    textContentType="password"
                    returnKeyType="go"
                    onSubmitEditing={submit}
                    editable={!busy}
                    style={{ paddingRight: 48 }}
                  />
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={show ? "Hide password" : "Show password"}
                    onPress={() => setShow((v) => !v)}
                    hitSlop={8}
                    style={{ position: "absolute", right: 4, top: 0, bottom: 0, width: 44, alignItems: "center", justifyContent: "center" }}
                  >
                    <Ionicons name={show ? "eye-off-outline" : "eye-outline"} size={20} color={C.mutedForeground} />
                  </Pressable>
                </View>
              </Field>

              <Button onPress={submit} loading={busy} style={{ marginTop: 4 }}>
                {busy ? "Signing in…" : "Sign in"}
              </Button>

              <View style={{ flexDirection: "row", gap: 10, backgroundColor: "#EBE3D4", borderRadius: 12, padding: 12 }}>
                <Ionicons name="key-outline" size={17} color={C.mutedForeground} style={{ marginTop: 1 }} />
                <Text style={[s.hint, { flex: 1, fontSize: 12.5 }]}>
                  Forgotten your password, or don&apos;t have an account yet? Ask your manager or administrator — they can set you up.
                </Text>
              </View>

              <View style={{ flexDirection: "row", justifyContent: "center", gap: 20, marginTop: 6 }}>
                <Pressable accessibilityRole="link" onPress={() => Linking.openURL(`${API_URL}/privacy`)} hitSlop={8}>
                  <Text style={[s.hint, { textDecorationLine: "underline" }]}>Privacy</Text>
                </Pressable>
                <Pressable accessibilityRole="link" onPress={() => Linking.openURL(`${API_URL}/support`)} hitSlop={8}>
                  <Text style={[s.hint, { textDecorationLine: "underline" }]}>Help & support</Text>
                </Pressable>
              </View>
            </View>
          </Reveal>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
