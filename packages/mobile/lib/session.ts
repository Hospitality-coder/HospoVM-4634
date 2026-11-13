import { Platform } from "react-native";
import * as SecureStore from "expo-secure-store";
import { useSyncExternalStore } from "react";

/**
 * The signed-in person's session token (Better Auth bearer token).
 * Kept in the phone's secure storage (Keychain / Keystore); the web preview uses localStorage.
 */
const KEY = "otg_bearer";
let token: string | null = null;
let loaded = false;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export function getToken() {
  return token;
}

export async function loadToken() {
  if (loaded) return token;
  try {
    token = Platform.OS === "web" ? globalThis.localStorage?.getItem(KEY) ?? null : await SecureStore.getItemAsync(KEY);
  } catch {
    token = null;
  }
  loaded = true;
  emit();
  return token;
}

export async function saveToken(t: string | null) {
  token = t;
  loaded = true;
  try {
    if (Platform.OS === "web") {
      if (t) globalThis.localStorage?.setItem(KEY, t);
      else globalThis.localStorage?.removeItem(KEY);
    } else if (t) await SecureStore.setItemAsync(KEY, t);
    else await SecureStore.deleteItemAsync(KEY);
  } catch {
    /* storage unavailable — stays in memory for this run */
  }
  emit();
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

/** `undefined` while loading from storage, then the token or null. */
export function useToken(): string | null | undefined {
  return useSyncExternalStore(subscribe, () => (loaded ? token : undefined), () => undefined);
}
