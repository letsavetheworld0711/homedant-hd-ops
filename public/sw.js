// 홈디포 출고 알림을 받는 서비스 워커 — 알림 표시와 클릭(앱 화면 열기)만 한다. 화면·데이터를 저장(캐시)하지 않는다.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));

self.addEventListener("push", (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (_) { d = { body: e.data ? e.data.text() : "" }; }
  const title = d.title || "HOMEDANT 홈디포 출고";
  e.waitUntil(self.registration.showNotification(title, {
    body: d.body || "",
    icon: "/homedant-logo.png",
    tag: d.tag || "hd",
    renotify: true,
    requireInteraction: !!d.sticky,
    data: { url: typeof d.url === "string" && d.url.startsWith("/") ? d.url : "/" },
  }));
});

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const url = new URL((e.notification.data && e.notification.data.url) || "/", self.location.origin).href;
  e.waitUntil((async () => {
    const list = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    const tab = list.find((c) => new URL(c.url).origin === self.location.origin);
    if (tab) {
      try { await tab.focus(); if ("navigate" in tab) await tab.navigate(url); return; } catch (_) { /* 아래에서 새 창 */ }
    }
    await self.clients.openWindow(url);
  })());
});
