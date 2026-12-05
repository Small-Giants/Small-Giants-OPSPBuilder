// Background push notifications (Firebase Cloud Messaging).
// The page registers this worker with its public Firebase config in the query string
// (see src/lib/push.ts). Messages carry a webpush notification payload, so the
// Firebase SDK shows them and opens their link on click; no handlers are needed here.
importScripts("https://www.gstatic.com/firebasejs/12.6.0/firebase-app-compat.js");
importScripts("https://www.gstatic.com/firebasejs/12.6.0/firebase-messaging-compat.js");

const config = Object.fromEntries(new URL(self.location.href).searchParams);
if (config.apiKey && config.messagingSenderId) {
  firebase.initializeApp(config);
  firebase.messaging();
}

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));
