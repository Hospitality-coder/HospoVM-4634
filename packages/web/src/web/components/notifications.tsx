import { useCallback, useEffect, useState } from "react";
import { Bell, BellOff, BellRing, ExternalLink, Share, SquarePlus, X } from "lucide-react";
import { usePushStatus, useRemovePushSubscription, useSavePushSubscription, useTestPush } from "@/queries/push";
import { currentSubscription, permission, pushSupport, registerSW, subscribe, toJSON, unsubscribeLocal, type PushSupport } from "@/lib/push";
import { toast } from "@/lib/toast";
import { errMsg } from "@/lib/api";
import { cn } from "@/lib/utils";
import { Button, Card, Spinner } from "@/components/ui/kit";
import { inApp } from "@/lib/app-mode";

type DeviceState = { support: PushSupport; perm: NotificationPermission | "unsupported"; endpoint: string | null; ready: boolean };

function useDevice() {
  const [s, setS] = useState<DeviceState>({ support: "ok", perm: "default", endpoint: null, ready: false });
  const refresh = useCallback(async () => {
    const support = pushSupport();
    let endpoint: string | null = null;
    if (support === "ok") {
      try {
        endpoint = (await currentSubscription())?.endpoint ?? null;
      } catch {
        endpoint = null;
      }
    }
    setS({ support, perm: permission(), endpoint, ready: true });
  }, []);
  useEffect(() => {
    refresh();
  }, [refresh]);
  return { ...s, refresh };
}

/**
 * Mounted once in the shell: registers the service worker and makes sure this
 * device's subscription belongs to whoever is signed in now.
 */
export function PushSync() {
  return inApp ? null : <PushSyncInner />;
}

function PushSyncInner() {
  const status = usePushStatus();
  const save = useSavePushSubscription();
  const { mutate } = save;
  useEffect(() => {
    if (pushSupport() !== "ok") return;
    registerSW()?.catch(() => {});
  }, []);
  useEffect(() => {
    if (!status.data?.configured || pushSupport() !== "ok" || permission() !== "granted") return;
    const known = status.data.endpoints;
    currentSubscription()
      .then((sub) => {
        if (sub && !known.includes(sub.endpoint)) mutate(toJSON(sub));
      })
      .catch(() => {});
  }, [status.data, mutate]);
  return null;
}

/** Turn notifications on/off for this device, with iPhone + preview-frame guidance. */
export function NotificationsCard(props: { className?: string; onDone?: () => void }) {
  return inApp ? null : <NotificationsCardInner {...props} />;
}

function NotificationsCardInner({ className, onDone }: { className?: string; onDone?: () => void }) {
  const status = usePushStatus();
  const save = useSavePushSubscription();
  const remove = useRemovePushSubscription();
  const test = useTestPush();
  const dev = useDevice();
  const [busy, setBusy] = useState(false);

  const on = !!dev.endpoint && !!status.data?.endpoints.includes(dev.endpoint) && dev.perm === "granted";

  async function enable() {
    if (!status.data?.publicKey) return;
    setBusy(true);
    try {
      const sub = await subscribe(status.data.publicKey);
      await save.mutateAsync(sub);
      await dev.refresh();
      const r = await test.mutateAsync({});
      toast(r.sent ? "Notifications on — check for a test notification" : "Notifications on for this device");
      onDone?.();
    } catch (e) {
      toast(errMsg(e), "err");
      await dev.refresh();
    } finally {
      setBusy(false);
    }
  }

  async function disable() {
    setBusy(true);
    try {
      const endpoint = (await unsubscribeLocal()) ?? dev.endpoint;
      if (endpoint) await remove.mutateAsync({ endpoint });
      await dev.refresh();
    } catch (e) {
      toast(errMsg(e), "err");
    } finally {
      setBusy(false);
    }
  }

  let icon = <Bell className="size-5" />;
  let title = "Get alerts on your phone";
  let body: React.ReactNode = "Turn on notifications on this phone and you'll get an alert for new announcements and for every message in your chat groups — even when the app is closed.";
  let action: React.ReactNode = null;

  if (!dev.ready || status.isLoading) {
    action = <Spinner className="size-4" />;
  } else if (status.data && !status.data.configured) {
    title = "Notifications aren't set up";
    body = "Push keys are missing on the server. Ask your administrator.";
  } else if (dev.support === "iframe") {
    body = "Notifications can only be turned on when the app is open in its own browser tab (not inside a preview).";
    action = (
      <Button size="sm" variant="secondary" icon={<ExternalLink className="size-3.5" />} onClick={() => window.open(window.location.href, "_blank", "noopener")}>
        Open in new tab
      </Button>
    );
  } else if (dev.support === "ios-install") {
    icon = <SquarePlus className="size-5" />;
    title = "On iPhone? Add the app to your Home Screen first";
    body = (
      <ol className="mt-1 space-y-1">
        <li className="flex items-center gap-1.5">1. In Safari, tap <Share className="inline size-3.5" /> Share</li>
        <li>2. Choose “Add to Home Screen”, then Add</li>
        <li>3. Open OT Group from your Home Screen and tap “Turn on” here</li>
      </ol>
    );
  } else if (dev.support === "unsupported") {
    icon = <BellOff className="size-5" />;
    title = "This browser can't receive notifications";
    body = "Use Chrome on Android, or Safari on iPhone (iOS 16.4 or later) from the Home Screen app.";
  } else if (dev.perm === "denied") {
    icon = <BellOff className="size-5" />;
    title = "Notifications are blocked";
    body = "You blocked notifications for this site. Allow them in your browser or phone settings for this site, then come back.";
  } else if (on) {
    icon = <BellRing className="size-5" />;
    title = "Notifications are on for this device";
    body = "This device gets an alert for new announcements and chat messages. Mute individual chat groups from Team Chat or My account.";
    action = (
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="secondary" loading={test.isPending} onClick={() => test.mutate({}, { onSuccess: (r) => toast(r.sent ? "Test sent" : "Couldn't reach this device", r.sent ? undefined : "err") })}>
          Send test
        </Button>
        <Button size="sm" variant="ghost" loading={busy} onClick={disable}>Turn off</Button>
      </div>
    );
  } else {
    action = (
      <Button size="sm" loading={busy} icon={<Bell className="size-3.5" />} onClick={enable}>
        Turn on
      </Button>
    );
  }

  return (
    <Card className={cn("flex flex-col gap-3 p-4 sm:flex-row sm:items-center", on && "border-jade/40", className)}>
      <span className={cn("grid size-10 shrink-0 place-items-center rounded-full", on ? "bg-jade/10 text-jade" : "bg-cinnabar-soft text-cinnabar")}>{icon}</span>
      <div className="min-w-0 flex-1">
        <div className="text-[14px] font-semibold">{title}</div>
        <div className="text-[12.5px] text-mute">{body}</div>
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </Card>
  );
}

const DISMISS_KEY = "otg_push_prompt_dismissed";

/** Dashboard nudge — hides once notifications are on or the user dismisses it. */
export function NotificationsNudge() {
  return inApp ? null : <NotificationsNudgeInner />;
}

function NotificationsNudgeInner() {
  const status = usePushStatus();
  const dev = useDevice();
  const [dismissed, setDismissed] = useState(() => {
    try {
      return localStorage.getItem(DISMISS_KEY) === "1";
    } catch {
      return false;
    }
  });
  if (dismissed || !dev.ready || !status.data?.configured) return null;
  const on = !!dev.endpoint && status.data.endpoints.includes(dev.endpoint) && dev.perm === "granted";
  if (on || dev.support === "unsupported") return null;
  const hide = () => {
    try {
      localStorage.setItem(DISMISS_KEY, "1");
    } catch {
      /* ignore */
    }
    setDismissed(true);
  };
  return (
    <div className="relative mb-5">
      <NotificationsCard className="pr-12" onDone={hide} />
      <button onClick={hide} aria-label="Dismiss" className="absolute top-3 right-3 rounded-full p-1.5 text-mute hover:bg-ink/5 hover:text-ink">
        <X className="size-4" />
      </button>
    </div>
  );
}
