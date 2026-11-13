import { type ReactNode, type Ref, useEffect, useRef } from "react";
import {
  ActivityIndicator, Animated, Pressable, StyleSheet, Switch, Text, TextInput, View,
  type StyleProp, type TextInputProps, type TextStyle, type ViewStyle,
} from "react-native";
import { router } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { Colors, Fonts } from "@/constants/theme";

export const C = Colors.light;

/* ───────── Typography ───────── */

export function Eyebrow({ children, color = C.mutedForeground, rule = true }: { children: ReactNode; color?: string; rule?: boolean }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
      <Text style={[s.eyebrow, { color }]}>{children}</Text>
      {rule && <View style={{ width: 28, height: 1, backgroundColor: C.gold }} />}
    </View>
  );
}

export function Title({ children, style, color = C.foreground }: { children: ReactNode; style?: StyleProp<TextStyle>; color?: string }) {
  return <Text style={[s.title, { color }, style]}>{children}</Text>;
}

export function Body({ children, style, muted, numberOfLines }: { children: ReactNode; style?: StyleProp<TextStyle>; muted?: boolean; numberOfLines?: number }) {
  return (
    <Text numberOfLines={numberOfLines} style={[s.body, muted && { color: C.mutedForeground }, style]}>
      {children}
    </Text>
  );
}

/* ───────── Layout ───────── */

/** Native header for stacked screens: back chevron, Cormorant title, optional right action. */
export function ScreenHeader({ title, eyebrow, right, onBack }: { title: string; eyebrow?: string; right?: ReactNode; onBack?: () => void }) {
  return (
    <View style={s.header}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Back"
        hitSlop={12}
        onPress={onBack ?? (() => (router.canGoBack() ? router.back() : router.replace("/")))}
        style={({ pressed }) => [s.headerBtn, pressed && { opacity: 0.6 }]}
      >
        <Ionicons name="chevron-back" size={24} color={C.foreground} />
      </Pressable>
      <View style={{ flex: 1, minWidth: 0 }}>
        {eyebrow ? <Text style={[s.eyebrow, { marginBottom: 1 }]} numberOfLines={1}>{eyebrow}</Text> : null}
        <Text style={s.headerTitle} numberOfLines={1}>{title}</Text>
      </View>
      {right ?? <View style={{ width: 40 }} />}
    </View>
  );
}

/** Large page heading used at the top of each tab. */
export function TabHeading({ eyebrow, title, right }: { eyebrow: string; title: string; right?: ReactNode }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "flex-end", paddingHorizontal: 20, paddingTop: 10, paddingBottom: 14, gap: 12 }}>
      <View style={{ flex: 1 }}>
        <Eyebrow>{eyebrow}</Eyebrow>
        <Title style={{ marginTop: 4 }}>{title}</Title>
      </View>
      {right}
    </View>
  );
}

export function Card({ children, style, dark, onPress, accessibilityLabel }: { children: ReactNode; style?: StyleProp<ViewStyle>; dark?: boolean; onPress?: () => void; accessibilityLabel?: string }) {
  const base = [s.card, dark && s.cardDark, style];
  if (!onPress) return <View style={base}>{children}</View>;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel} onPress={onPress} style={({ pressed }) => [...base, pressed && { opacity: 0.85, transform: [{ scale: 0.995 }] }]}>
      {children}
    </Pressable>
  );
}

/** Staggered fade-up on first render (matches the website's page-load motion). */
export function Reveal({ i = 0, children, style }: { i?: number; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(v, { toValue: 1, duration: 380, delay: Math.min(i, 10) * 45, useNativeDriver: false }).start();
  }, [v, i]);
  return (
    <Animated.View style={[style, { opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }) }] }]}>
      {children}
    </Animated.View>
  );
}

/* ───────── Controls ───────── */

type BtnVariant = "primary" | "ink" | "outline" | "ghost" | "danger";

export function Button({
  children, onPress, variant = "primary", loading, disabled, icon, small, style, accessibilityLabel,
}: {
  children?: ReactNode; onPress?: () => void; variant?: BtnVariant; loading?: boolean; disabled?: boolean;
  icon?: keyof typeof Ionicons.glyphMap; small?: boolean; style?: StyleProp<ViewStyle>; accessibilityLabel?: string;
}) {
  const bg = { primary: C.primary, ink: C.ink, outline: "transparent", ghost: "transparent", danger: "transparent" }[variant];
  const fg = { primary: C.primaryForeground, ink: C.paper, outline: C.foreground, ghost: C.foreground, danger: C.destructive }[variant];
  const border = variant === "outline" ? C.foreground : variant === "danger" ? "#EBC0B8" : "transparent";
  const off = disabled || loading;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled: !!off, busy: !!loading }}
      disabled={off}
      onPress={onPress}
      style={({ pressed }) => [
        s.btn,
        small && s.btnSmall,
        { backgroundColor: bg, borderColor: border, opacity: disabled ? 0.45 : pressed ? 0.8 : 1 },
        style,
      ]}
    >
      {loading ? <ActivityIndicator size="small" color={fg} /> : icon ? <Ionicons name={icon} size={small ? 15 : 17} color={fg} /> : null}
      {children ? <Text style={[s.btnText, small && { fontSize: 13 }, { color: fg }]}>{children}</Text> : null}
    </Pressable>
  );
}

export function IconButton({ icon, onPress, label, color = C.foreground, loading }: { icon: keyof typeof Ionicons.glyphMap; onPress: () => void; label: string; color?: string; loading?: boolean }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} hitSlop={10} onPress={onPress} style={({ pressed }) => [s.headerBtn, pressed && { opacity: 0.6 }]}>
      {loading ? <ActivityIndicator size="small" color={color} /> : <Ionicons name={icon} size={22} color={color} />}
    </Pressable>
  );
}

export function Toggle({ value, onChange, disabled, label }: { value: boolean; onChange: (v: boolean) => void; disabled?: boolean; label: string }) {
  return (
    <Switch
      accessibilityLabel={label}
      value={value}
      disabled={disabled}
      onValueChange={onChange}
      trackColor={{ false: "#D9CDB8", true: C.jade }}
      thumbColor="#FFFCF6"
      ios_backgroundColor="#D9CDB8"
    />
  );
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <View style={{ gap: 6 }}>
      <Text style={s.label}>{label}</Text>
      {children}
      {hint ? <Text style={s.hint}>{hint}</Text> : null}
    </View>
  );
}

export function Input(props: TextInputProps & { invalid?: boolean; ref?: Ref<TextInput> }) {
  const { invalid, style, ...rest } = props;
  return <TextInput placeholderTextColor="#A39584" {...rest} style={[s.input, invalid && { borderColor: C.destructive }, style]} />;
}

/* ───────── Feedback ───────── */

type Tone = "red" | "gold" | "jade" | "amber" | "ink" | "mute" | "navy";
const TONES: Record<Tone, [string, string]> = {
  red: ["#F7DDD6", "#B0201A"],
  gold: ["#F1E6CF", "#8A6A2E"],
  jade: ["#DCEAE3", "#2F6B57"],
  amber: ["#F6E7C8", "#8E6012"],
  ink: [C.ink, C.paper],
  mute: ["#EBE3D4", "#6B5F53"],
  navy: ["#E1DEF0", C.navy],
};

export function Pill({ children, tone = "mute", icon }: { children: ReactNode; tone?: Tone; icon?: keyof typeof Ionicons.glyphMap }) {
  const [bg, fg] = TONES[tone];
  return (
    <View style={[s.pill, { backgroundColor: bg }]}>
      {icon ? <Ionicons name={icon} size={11} color={fg} /> : null}
      <Text style={[s.pillText, { color: fg }]}>{children}</Text>
    </View>
  );
}

export function Avatar({ name, color, size = 40 }: { name: string; color?: string | null; size?: number }) {
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("");
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: color ?? C.gold, alignItems: "center", justifyContent: "center" }}>
      <Text style={{ color: "#FFFCF6", fontFamily: Fonts.sansSemi, fontSize: size * 0.36 }}>{initials}</Text>
    </View>
  );
}

export function Loading({ label = "Loading…", full }: { label?: string; full?: boolean }) {
  return (
    <View style={[{ alignItems: "center", justifyContent: "center", padding: 32, gap: 10 }, full && { flex: 1 }]}>
      <ActivityIndicator color={C.primary} />
      <Text style={[s.body, { color: C.mutedForeground, fontSize: 13 }]}>{label}</Text>
    </View>
  );
}

export function Empty({ icon, title, body, action }: { icon: keyof typeof Ionicons.glyphMap; title: string; body?: string; action?: ReactNode }) {
  return (
    <View style={{ alignItems: "center", padding: 28, gap: 8 }}>
      <View style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: "#EBE3D4", alignItems: "center", justifyContent: "center" }}>
        <Ionicons name={icon} size={22} color={C.mutedForeground} />
      </View>
      <Text style={[s.body, { fontFamily: Fonts.sansSemi, textAlign: "center" }]}>{title}</Text>
      {body ? <Text style={[s.body, { color: C.mutedForeground, textAlign: "center", fontSize: 13 }]}>{body}</Text> : null}
      {action}
    </View>
  );
}

export function ErrorNote({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <View style={s.error}>
      <Ionicons name="alert-circle" size={18} color={C.destructive} />
      <Text style={[s.body, { flex: 1, fontSize: 13, color: "#8E1F19" }]}>{message}</Text>
      {onRetry ? (
        <Pressable accessibilityRole="button" onPress={onRetry} hitSlop={8}>
          <Text style={{ fontFamily: Fonts.sansSemi, color: C.destructive, fontSize: 13 }}>Retry</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export function Row({ icon, title, subtitle, onPress, right, tint = C.foreground, chevron = true }: {
  icon: keyof typeof Ionicons.glyphMap; title: string; subtitle?: string; onPress?: () => void; right?: ReactNode; tint?: string; chevron?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole={onPress ? "button" : undefined}
      accessibilityLabel={title}
      disabled={!onPress}
      onPress={onPress}
      style={({ pressed }) => [s.row, pressed && { backgroundColor: "#F3ECDF" }]}
    >
      <View style={[s.rowIcon, { backgroundColor: tint === C.foreground ? "#EFE7DA" : `${tint}1A` }]}>
        <Ionicons name={icon} size={18} color={tint} />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={[s.body, { fontFamily: Fonts.sansMedium, color: tint === C.destructive ? C.destructive : C.foreground }]} numberOfLines={1}>{title}</Text>
        {subtitle ? <Text style={[s.hint, { marginTop: 1 }]} numberOfLines={2}>{subtitle}</Text> : null}
      </View>
      {right}
      {onPress && chevron ? <Ionicons name="chevron-forward" size={18} color="#B5A893" /> : null}
    </Pressable>
  );
}

export function Divider() {
  return <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: C.border, marginLeft: 62 }} />;
}

export const s = StyleSheet.create({
  eyebrow: { fontFamily: Fonts.sansSemi, fontSize: 10.5, letterSpacing: 1.7, textTransform: "uppercase", color: C.mutedForeground },
  title: { fontFamily: Fonts.display, fontSize: 34, lineHeight: 38, color: C.foreground },
  body: { fontFamily: Fonts.sans, fontSize: 14.5, lineHeight: 21, color: C.foreground },
  header: {
    flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 8, paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.border, backgroundColor: C.background,
  },
  headerBtn: { width: 40, height: 40, alignItems: "center", justifyContent: "center", borderRadius: 20 },
  headerTitle: { fontFamily: Fonts.display, fontSize: 24, lineHeight: 28, color: C.foreground },
  card: { backgroundColor: C.card, borderRadius: 16, borderWidth: StyleSheet.hairlineWidth, borderColor: C.border, padding: 16 },
  cardDark: { backgroundColor: C.ink, borderColor: "#3A2F25" },
  btn: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, height: 48, paddingHorizontal: 18, borderRadius: 12, borderWidth: 1 },
  btnSmall: { height: 36, paddingHorizontal: 12, borderRadius: 10 },
  btnText: { fontFamily: Fonts.sansSemi, fontSize: 15 },
  label: { fontFamily: Fonts.sansMedium, fontSize: 13, color: C.foreground },
  hint: { fontFamily: Fonts.sans, fontSize: 12, lineHeight: 17, color: C.mutedForeground },
  input: {
    height: 50, borderRadius: 12, borderWidth: 1, borderColor: C.border, backgroundColor: C.card, paddingHorizontal: 14,
    fontFamily: Fonts.sans, fontSize: 16, color: C.foreground,
  },
  pill: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, alignSelf: "flex-start" },
  pillText: { fontFamily: Fonts.sansSemi, fontSize: 11 },
  error: { flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: "#F7DDD6", borderRadius: 12, padding: 12 },
  row: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 14, paddingVertical: 12 },
  rowIcon: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center" },
});
