// Push notifications via Firebase Cloud Messaging.
import { deleteDoc, doc, setDoc } from "firebase/firestore";
import { app, db, firebaseConfig } from "@/lib/firebase";
import { APP_NAME } from "@/lib/brand";

/** Optional: without it Firebase uses its default web push key. */
const VAPID_KEY = process.env.NEXT_PUBLIC_FIREBASE_VAPID_KEY || undefined;

const ICON = "/icon-192.png";
const BADGE = "/badge-96.png";

/**
 * - unsupported: this browser can't receive push
 * - needs-install: iPhone/iPad Safari; push only works after Add to Home Screen
 * - default / granted / denied: the browser's notification permission
 */
export type PushStatus = "unsupported" | "needs-install" | NotificationPermission;

export function isIOS(): boolean {
  return (
    /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)
  );
}

export function isStandalone(): boolean {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as { standalone?: boolean }).standalone === true
  );
}

async function messaging() {
  // Imported lazily: the messaging bundle is dead weight for anyone who never turns push on.
  const mod = await import("firebase/messaging");
  if (!(await mod.isSupported().catch(() => false))) return null;
  return { mod, instance: mod.getMessaging(app) };
}

export async function getPushStatus(): Promise<PushStatus> {
  if (typeof window === "undefined") return "unsupported";
  if (isIOS() && !isStandalone()) return "needs-install";
  if (!("Notification" in window) || !("serviceWorker" in navigator)) return "unsupported";
  if (!(await messaging())) return "unsupported";
  return Notification.permission;
}

/** The worker gets the public Firebase config in its URL, so it is defined in one place. */
async function activeRegistration(): Promise<ServiceWorkerRegistration> {
  const params = new URLSearchParams(firebaseConfig as Record<string, string>);
  const registration = await navigator.serviceWorker.register(`/firebase-messaging-sw.js?${params}`);
  const worker = registration.installing ?? registration.waiting;
  if (!registration.active && worker) {
    await new Promise<void>((resolve) => {
      worker.addEventListener("statechange", () => {
        if (worker.state === "activated") resolve();
      });
    });
  }
  return registration;
}

/** Stores the token keyed by its own value, so re-registering the same browser is a no-op. */
async function registerDevice(userId: string): Promise<string | null> {
  const m = await messaging();
  if (!m) return null;
  const token = await m.mod.getToken(m.instance, {
    vapidKey: VAPID_KEY,
    serviceWorkerRegistration: await activeRegistration(),
  });
  if (!token) return null;
  await setDoc(doc(db, "users", userId, "pushTokens", token), {
    updatedAt: new Date().toISOString(),
    userAgent: navigator.userAgent.slice(0, 300),
  });
  return token;
}

/** Asks for permission (must run from a user tap) and registers this device. */
export async function subscribeToPush(userId: string): Promise<string | null> {
  const status = await getPushStatus();
  if (status === "unsupported" || status === "needs-install") return null;
  if ((await Notification.requestPermission()) !== "granted") return null;
  try {
    return await registerDevice(userId);
  } catch (error) {
    console.error("Push registration failed:", error);
    return null;
  }
}

let syncedFor: string | null = null;

/** Tokens rotate; re-send this device's current token once per page load if push is already allowed. */
export async function syncPushToken(userId: string): Promise<void> {
  if (syncedFor === userId || (await getPushStatus()) !== "granted") return;
  syncedFor = userId;
  try {
    await registerDevice(userId);
  } catch (error) {
    console.warn("Push token refresh failed:", error);
  }
}

/** Stops pushes to this device, so the next person to sign in here doesn't get them. */
export async function removePushToken(userId: string): Promise<void> {
  if (typeof Notification === "undefined" || Notification.permission !== "granted") return;
  try {
    const m = await messaging();
    if (!m) return;
    const token = await m.mod.getToken(m.instance, {
      vapidKey: VAPID_KEY,
      serviceWorkerRegistration: await activeRegistration(),
    });
    if (token) await deleteDoc(doc(db, "users", userId, "pushTokens", token));
    await m.mod.deleteToken(m.instance);
  } catch (error) {
    console.warn("Couldn't remove push token:", error);
  } finally {
    syncedFor = null;
  }
}

/** While the app is open, pushes arrive here instead of as system notifications. */
export async function onForegroundPush(
  callback: (payload: { title: string; body: string; url?: string }) => void
): Promise<() => void> {
  const m = await messaging();
  if (!m) return () => undefined;
  return m.mod.onMessage(m.instance, (payload) => {
    callback({
      title: payload.notification?.title ?? APP_NAME,
      body: payload.notification?.body ?? "",
      url: payload.data?.url,
    });
  });
}

export async function showLocalNotification(
  title: string,
  options: NotificationOptions = {}
): Promise<void> {
  if (!("Notification" in window) || Notification.permission !== "granted") return;
  const registration = await navigator.serviceWorker?.getRegistration();
  const full = { icon: ICON, badge: BADGE, ...options };
  if (registration) await registration.showNotification(title, full);
  else new Notification(title, full);
}
