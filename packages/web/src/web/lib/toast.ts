import { useSyncExternalStore } from "react";

export type Toast = { id: number; msg: string; tone: "ok" | "err" };
let toasts: Toast[] = [];
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());
let n = 0;

export function toast(msg: string, tone: Toast["tone"] = "ok") {
  const id = ++n;
  toasts = [...toasts, { id, msg, tone }];
  emit();
  setTimeout(() => {
    toasts = toasts.filter((t) => t.id !== id);
    emit();
  }, 3200);
}

export function useToasts() {
  return useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => subs.delete(f);
    },
    () => toasts,
  );
}
