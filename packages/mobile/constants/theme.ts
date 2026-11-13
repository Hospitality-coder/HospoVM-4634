import { Platform } from "react-native";

/**
 * OT Group brand tokens — same palette as the website (see design.md):
 * ink, rice paper, cinnabar, gold and jade. The app is light-only, like the website,
 * so both schemes share one palette.
 */
const brand = {
  background: "#F4EEE3", // rice paper
  foreground: "#15110E", // ink
  card: "#FFFCF6",
  cardForeground: "#15110E",
  primary: "#D7261E", // cinnabar
  primaryForeground: "#FFFCF6",
  secondary: "#EBE3D4", // paper-2
  secondaryForeground: "#15110E",
  muted: "#EBE3D4",
  mutedForeground: "#7A6E62",
  accent: "#B8924A", // gold
  accentForeground: "#15110E",
  border: "#E0D5C2",
  destructive: "#D7261E",
  success: "#2F6B57", // jade
  warning: "#C98A1B",
  ink: "#15110E",
  ink2: "#231C17",
  paper: "#F4EEE3",
  gold: "#B8924A",
  jade: "#2F6B57",
  navy: "#160F3F",
} as const;

export const Colors = { light: brand, dark: brand } as const;

export type ColorScheme = keyof typeof Colors;
export type ThemeColors = (typeof Colors)[ColorScheme];

/** Font families loaded in app/_layout.tsx (Poppins body, Cormorant Garamond display). */
export const Fonts = {
  sans: "Poppins_400Regular",
  sansMedium: "Poppins_500Medium",
  sansSemi: "Poppins_600SemiBold",
  sansBold: "Poppins_700Bold",
  display: "CormorantGaramond_600SemiBold",
  displayBold: "CormorantGaramond_700Bold",
  mono: Platform.select({ ios: "ui-monospace", default: "monospace" }) as string,
};
