import { useEffect, useState } from "react";
import { AppState, KeyboardAvoidingView, Linking, Platform, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import Constants from "expo-constants";
import { Fonts } from "@/constants/theme";
import { useMe } from "@/queries/me";
import { useAccount, useDeleteMe, useRemoveAppDevice, useRemoveDevice, useSetPhone } from "@/queries/account";
import { useSetMute } from "@/queries/chat";
import { errMessage } from "@/lib/api";
import { forgetSession, signOut } from "@/lib/auth";
import { pushPermission, registerPush, type PushState } from "@/lib/push";
import { dateOf } from "@/lib/format";
import { webHref } from "@/lib/links";
import { Avatar, Button, C, Card, Divider, ErrorNote, Eyebrow, Field, IconButton, Input, Loading, Pill, Row, ScreenHeader, Toggle, s } from "@/components/ui";

export default function Account() {
  const me = useMe().data;
  const q = useAccount();
  const a = q.data;

  return (
    <SafeAreaView edges={["top", "left", "right"]} style={{ flex: 1, backgroundColor: C.background }}>
      <ScreenHeader title="My account" eyebrow={me?.workspace.name ?? "OT Group"} />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"} keyboardVerticalOffset={0}>
        {q.isLoading ? (
          <Loading full />
        ) : q.error || !a ? (
          <View style={{ padding: 16 }}>
            <ErrorNote message={errMessage(q.error)} onRetry={() => q.refetch()} />
          </View>
        ) : (
          <ScrollView contentContainerStyle={{ padding: 16, gap: 18, paddingBottom: 56 }} keyboardShouldPersistTaps="handled">
            <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
              <Avatar name={a.name} color={me?.avatarColor} size={58} />
              <View style={{ flex: 1 }}>
                <Text style={{ fontFamily: Fonts.display, fontSize: 26, lineHeight: 30, color: C.foreground }}>{a.name}</Text>
                <View style={{ flexDirection: "row", gap: 6, marginTop: 4, flexWrap: "wrap" }}>
                  <Pill tone={a.role === "admin" ? "red" : a.role === "manager" ? "gold" : "mute"}>{a.role[0].toUpperCase() + a.role.slice(1)}</Pill>
                  {a.position ? <Pill tone="mute">{a.position}</Pill> : null}
                </View>
              </View>
            </View>

            <PhoneCard phone={a.phone} />
            <AlertsCard groups={a.groups} />
            <DevicesCard apps={a.apps} devices={a.devices} />

            <View>
              <Eyebrow>Security & help</Eyebrow>
              <Card style={{ padding: 0, marginTop: 8 }}>
                <Row icon="key-outline" title="Change password" onPress={() => router.push("/change-password")} />
                <Divider />
                <Row icon="shield-outline" title="Privacy" subtitle="What OT Group stores and why" onPress={() => router.push(webHref("/privacy") as never)} />
                <Divider />
                <Row icon="help-buoy-outline" title="Help & support" onPress={() => router.push(webHref("/support") as never)} />
                <Divider />
                <Row icon="log-out-outline" title="Sign out" onPress={() => signOut()} chevron={false} />
              </Card>
            </View>

            <DeleteCard />
            <Text style={[s.hint, { textAlign: "center" }]}>OT Group app {Constants.expoConfig?.version ?? ""}</Text>
          </ScrollView>
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function PhoneCard({ phone }: { phone: string | null }) {
  const set = useSetPhone();
  const [value, setValue] = useState(phone ?? "");
  const [saved, setSaved] = useState(false);
  const changed = value.trim() !== (phone ?? "");
  return (
    <View>
      <Eyebrow>Contact</Eyebrow>
      <Card style={{ marginTop: 8, gap: 10 }}>
        <Field label="Mobile number" hint="Shared with people in your chat groups so they can call you. Leave empty to hide it.">
          <Input accessibilityLabel="Mobile number" value={value} onChangeText={(t) => { setValue(t); setSaved(false); }} placeholder="0412 345 678" keyboardType="phone-pad" autoComplete="tel" textContentType="telephoneNumber" />
        </Field>
        {set.error ? <ErrorNote message={errMessage(set.error)} /> : null}
        {saved && !changed ? <Text style={[s.hint, { color: C.jade }]}>Saved.</Text> : null}
        {changed ? (
          <Button small onPress={() => set.mutate({ phone: value.trim() }, { onSuccess: () => setSaved(true) })} loading={set.isPending} style={{ alignSelf: "flex-start" }}>
            Save number
          </Button>
        ) : null}
      </Card>
    </View>
  );
}

function AlertsCard({ groups }: { groups: { id: number; name: string; color: string; muted: boolean }[] }) {
  const mute = useSetMute();
  const [perm, setPerm] = useState<PushState | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const check = () => pushPermission().then(setPerm).catch(() => setPerm("unavailable"));
    check();
    const sub = AppState.addEventListener("change", (st) => st === "active" && check());
    return () => sub.remove();
  }, []);

  const turnOn = async () => {
    setBusy(true);
    const r = await registerPush(true).catch(() => "unavailable" as const);
    setPerm(r);
    setBusy(false);
    if (r === "denied") Linking.openSettings().catch(() => {});
  };

  return (
    <View>
      <Eyebrow>Phone alerts</Eyebrow>
      <Card style={{ marginTop: 8, padding: 0 }}>
        <View style={{ padding: 14, gap: 8 }}>
          {perm === "granted" ? (
            <Text style={s.body}>Alerts are on for this phone. Choose which chat groups can notify you.</Text>
          ) : perm === "unavailable" ? (
            <Text style={[s.body, { color: C.mutedForeground }]}>Alerts work in the installed OT Group app on your phone. You can still choose which groups notify you.</Text>
          ) : perm === null ? (
            <Text style={[s.body, { color: C.mutedForeground }]}>Checking…</Text>
          ) : (
            <>
              <Text style={s.body}>
                {perm === "denied" ? "Alerts are turned off for OT Group in your phone's settings." : "Get an alert when someone messages your groups or a new announcement goes out."}
              </Text>
              <Button small icon="notifications-outline" onPress={turnOn} loading={busy} style={{ alignSelf: "flex-start" }}>
                {perm === "denied" ? "Open settings" : "Turn on alerts"}
              </Button>
            </>
          )}
        </View>
        {groups.map((g) => (
          <View key={g.id}>
            <Divider />
            <View style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 14, paddingVertical: 10 }}>
              <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: g.color }} />
              <Text style={[s.body, { flex: 1 }]} numberOfLines={1}>{g.name}</Text>
              <Toggle label={`Alerts for ${g.name}`} value={!g.muted} onChange={(on) => mute.mutate({ groupId: g.id, muted: !on })} />
            </View>
          </View>
        ))}
      </Card>
    </View>
  );
}

type AppDev = { id: number; device: string | null; platform: string; createdAt: Date | string | null; lastUsedAt: Date | string | null };
type WebDev = { id: number; device: string | null; createdAt: Date | string | null; lastUsedAt: Date | string | null };

function DevicesCard({ apps, devices }: { apps: AppDev[]; devices: WebDev[] }) {
  const rmApp = useRemoveAppDevice();
  const rmWeb = useRemoveDevice();
  const all = [
    ...apps.map((d) => ({ key: `a${d.id}`, id: d.id, app: true, name: d.device ?? (d.platform === "ios" ? "iPhone" : "Android phone"), since: d.lastUsedAt ?? d.createdAt })),
    ...devices.map((d) => ({ key: `w${d.id}`, id: d.id, app: false, name: d.device ?? "Web browser", since: d.lastUsedAt ?? d.createdAt })),
  ];
  return (
    <View>
      <Eyebrow>Devices getting alerts</Eyebrow>
      <Card style={{ marginTop: 8, padding: 0 }}>
        {all.length === 0 ? (
          <Text style={[s.hint, { padding: 14 }]}>No devices yet.</Text>
        ) : (
          all.map((d, i) => (
            <View key={d.key}>
              {i ? <Divider /> : null}
              <View style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 14, paddingVertical: 10 }}>
                <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
                  <Text style={s.body} numberOfLines={1}>{d.name.replace(" · OT Group app", "")}</Text>
                  <View style={{ flexDirection: "row", gap: 6, alignItems: "center" }}>
                    <Pill tone={d.app ? "red" : "mute"}>{d.app ? "OT Group app" : "Website"}</Pill>
                    <Text style={s.hint}>since {dateOf(d.since)}</Text>
                  </View>
                </View>
                <IconButton
                  icon="close-circle-outline"
                  color={C.mutedForeground}
                  label={`Stop alerts on ${d.name}`}
                  loading={(d.app ? rmApp : rmWeb).isPending && (d.app ? rmApp : rmWeb).variables?.id === d.id}
                  onPress={() => (d.app ? rmApp : rmWeb).mutate({ id: d.id })}
                />
              </View>
            </View>
          ))
        )}
      </Card>
    </View>
  );
}

function DeleteCard() {
  const del = useDeleteMe();
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState("");

  const confirm = () =>
    del.mutate(
      { password },
      {
        onSuccess: async () => {
          await forgetSession();
          router.replace("/login");
        },
      },
    );

  return (
    <View>
      <Eyebrow color={C.destructive}>Delete account</Eyebrow>
      <Card style={{ marginTop: 8, gap: 10 }}>
        {!open ? (
          <>
            <Text style={[s.body, { color: C.mutedForeground }]}>Permanently delete your OT Group account and sign out everywhere.</Text>
            <Button variant="danger" small icon="trash-outline" onPress={() => setOpen(true)} style={{ alignSelf: "flex-start" }}>
              Delete my account
            </Button>
          </>
        ) : (
          <>
            <Text style={s.body}>This removes your sign-in, phone number, email and devices straight away, and you won&apos;t be able to sign in again. Records your workplace must keep, like past shifts and signed-off checklists, stay with the business.</Text>
            <Field label="Enter your password to confirm">
              <Input accessibilityLabel="Password to confirm deletion" value={password} onChangeText={setPassword} secureTextEntry autoCapitalize="none" textContentType="password" />
            </Field>
            {del.error ? <ErrorNote message={errMessage(del.error)} /> : null}
            <View style={{ flexDirection: "row", gap: 8 }}>
              <Button variant="ghost" small onPress={() => { setOpen(false); setPassword(""); del.reset(); }}>
                Cancel
              </Button>
              <Button small onPress={confirm} disabled={!password} loading={del.isPending} icon="trash-outline" style={{ flex: 1, backgroundColor: C.destructive }}>
                Delete permanently
              </Button>
            </View>
          </>
        )}
      </Card>
    </View>
  );
}
