import { logger } from "firebase-functions";
import { getMessaging } from "firebase-admin/messaging";
import { db } from "../firestore";
import { EMAIL_NOTIFICATIONS } from "../config";
import { deepLink, sendEmail } from "./email";
import {
  channelsFor,
  DEFAULT_PREFERENCES,
  type NotificationDoc,
  type NotificationIntent,
  type NotificationPreferences,
} from "./types";
import type { UserRecord } from "../types";

/** Errors meaning the token will never work again. */
const DEAD_TOKEN_ERRORS = new Set([
  "messaging/registration-token-not-registered",
  "messaging/invalid-registration-token",
]);

/** Repeats inside this window collapse into the existing notification. */
const DEDUPE_WINDOW_MS = 6 * 60 * 60 * 1000;

export async function dispatch(intents: NotificationIntent[]): Promise<number> {
  let delivered = 0;

  // One recipient usually receives several intents from the same write.
  const byRecipient = new Map<string, NotificationIntent[]>();
  for (const intent of intents) {
    byRecipient.set(intent.recipientId, [
      ...(byRecipient.get(intent.recipientId) ?? []),
      intent,
    ]);
  }

  for (const [recipientId, list] of byRecipient) {
    const [profile, preferences] = await Promise.all([
      loadProfile(recipientId),
      loadPreferences(recipientId),
    ]);

    // ClickUp placeholders have never signed in, so they hear about their
    // goals in ClickUp rather than from an app they have not used.
    if (!profile || profile.deletedAt || profile.source === "clickup") continue;

    for (const intent of list) {
      try {
        if (await alreadySent(recipientId, intent.dedupeKey)) continue;

        const channels = channelsFor(intent.kind, preferences);
        const url = deepLink(intent.view, intent.goalId);

        if (channels.inApp) {
          const doc: NotificationDoc = {
            kind: intent.kind,
            title: intent.title,
            body: intent.body,
            view: intent.view,
            goalId: intent.goalId,
            dedupeKey: intent.dedupeKey,
            createdAt: new Date().toISOString(),
            read: false,
            url,
          };
          await db().collection(`users/${recipientId}/notifications`).add(doc);
        }

        if (channels.email && profile.email && EMAIL_NOTIFICATIONS.value()) {
          await sendEmail({
            to: profile.email,
            subject: intent.title,
            heading: intent.title,
            body: intent.body,
            ctaLabel: "Open Cascade",
            ctaUrl: url,
            // A retried trigger invocation reuses the key, so Resend collapses
            // it instead of sending the same notice twice.
            idempotencyKey: `${recipientId}:${intent.dedupeKey}`,
          });
        }

        if (channels.push) {
          await sendPush(recipientId, intent, url);
        }

        delivered += 1;
      } catch (error) {
        // One bad recipient must not stop the rest of the fan-out.
        logger.error("Notification dispatch failed", {
          recipientId,
          kind: intent.kind,
          error: (error as Error)?.message ?? String(error),
        });
      }
    }
  }

  return delivered;
}

async function loadProfile(userId: string): Promise<UserRecord | null> {
  const snap = await db().doc(`users/${userId}`).get();
  return snap.exists ? ({ id: snap.id, ...snap.data() } as UserRecord) : null;
}

async function loadPreferences(userId: string): Promise<NotificationPreferences> {
  const snap = await db().doc(`users/${userId}/settings/notifications`).get();
  if (!snap.exists) return DEFAULT_PREFERENCES;

  const stored = snap.data() as Partial<NotificationPreferences>;
  return {
    defaults: { ...DEFAULT_PREFERENCES.defaults, ...stored.defaults },
    byKind: { ...DEFAULT_PREFERENCES.byKind, ...stored.byKind },
    digestOnly: stored.digestOnly ?? DEFAULT_PREFERENCES.digestOnly,
  };
}

async function alreadySent(userId: string, dedupeKey: string): Promise<boolean> {
  const cutoff = new Date(Date.now() - DEDUPE_WINDOW_MS).toISOString();
  const snap = await db()
    .collection(`users/${userId}/notifications`)
    .where("dedupeKey", "==", dedupeKey)
    .where("createdAt", ">=", cutoff)
    .limit(1)
    .get();
  return !snap.empty;
}

async function sendPush(
  userId: string,
  intent: NotificationIntent,
  url: string
): Promise<void> {
  const tokensSnap = await db().collection(`users/${userId}/pushTokens`).get();
  const tokens = tokensSnap.docs.map((d) => d.id).filter(Boolean);
  if (tokens.length === 0) return;

  // Only a webpush notification, never a top-level one: with both, the
  // service worker's SDK would show the message twice.
  const response = await getMessaging().sendEachForMulticast({
    tokens,
    data: { view: intent.view, goalId: intent.goalId ?? "", url },
    webpush: {
      notification: {
        title: intent.title,
        body: intent.body,
        icon: "/icon-192.png",
        badge: "/badge-96.png",
        tag: intent.dedupeKey,
      },
      fcmOptions: url.startsWith("https://") ? { link: url } : undefined,
      headers: { Urgency: "high", TTL: String(60 * 60 * 24) },
    },
  });

  // Tokens go stale when a browser profile is cleared; drop them so the list
  // does not grow forever. Other failures may be transient, so keep the token.
  const stale = response.responses
    .map((r, index) =>
      !r.success && r.error && DEAD_TOKEN_ERRORS.has(r.error.code) ? tokens[index] : null
    )
    .filter((token): token is string => Boolean(token));

  await Promise.all(
    stale.map((token) =>
      db().doc(`users/${userId}/pushTokens/${token}`).delete().catch(() => undefined)
    )
  );
}
