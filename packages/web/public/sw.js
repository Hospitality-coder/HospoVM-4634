/* Oriental Teahouse Group — service worker for push notifications. */
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { title: "Oriental Teahouse", body: event.data ? event.data.text() : "" };
  }
  const title = data.title || "New announcement";
  event.waitUntil(
    (async () => {
      // Already looking at this exact chat on screen? Skip the banner — the message appears live.
      if (data.tag && data.tag.startsWith("chat-") && data.url) {
        const wins = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
        const target = new URL(data.url, self.location.origin);
        const watching = wins.some((w) => {
          if (!w.focused || w.visibilityState !== "visible") return false;
          const u = new URL(w.url);
          return u.pathname === target.pathname && u.searchParams.get("g") === target.searchParams.get("g");
        });
        if (watching) return;
      }
      await self.registration.showNotification(title, {
        body: data.body || "",
        icon: "/icons/icon-192.png",
        badge: "/icons/badge-96.png",
        tag: data.tag,
        renotify: Boolean(data.tag),
        data: { url: data.url || "/announcements" },
      });
    })(),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL((event.notification.data && event.notification.data.url) || "/", self.location.origin).href;
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((wins) => {
      for (const w of wins) {
        if (new URL(w.url).origin === self.location.origin && "focus" in w) {
          w.navigate(url);
          return w.focus();
        }
      }
      return self.clients.openWindow(url);
    }),
  );
});
