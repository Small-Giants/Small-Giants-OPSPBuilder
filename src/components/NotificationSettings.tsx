"use client";

import { useEffect, useState } from "react";
import { doc, onSnapshot, setDoc } from "firebase/firestore";
import { db } from "@/lib/firebase";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/contexts/AuthContext";
import PushOptIn from "@/components/PushOptIn";
import { usePushNotifications } from "@/hooks/use-push-notifications";
import { EMAIL_NOTIFICATIONS_ENABLED } from "@/lib/features";
import {
  DEFAULT_PREFERENCES,
  NOTIFICATION_KINDS,
  NOTIFICATION_KIND_LABELS,
  resolveChannels,
  type NotificationKind,
  type NotificationPreferences,
} from "@/types";
import { BellIcon, Smartphone } from "lucide-react";

const CHANNELS = EMAIL_NOTIFICATIONS_ENABLED
  ? (["inApp", "email", "push"] as const)
  : (["inApp", "push"] as const);

const CHANNEL_LABELS = { inApp: "In app", email: "Email", push: "Push" } as const;

const GRID_COLUMNS = EMAIL_NOTIFICATIONS_ENABLED
  ? "grid-cols-[1fr_auto_auto_auto]"
  : "grid-cols-[1fr_auto_auto]";

const DELIVERY = EMAIL_NOTIFICATIONS_ENABLED ? "email and push" : "push";

export default function NotificationSettings() {
  const { toast } = useToast();
  const { user, hasRole } = useAuth();

  const [preferences, setPreferences] =
    useState<NotificationPreferences>(DEFAULT_PREFERENCES);
  const [saving, setSaving] = useState(false);
  const push = usePushNotifications();

  useEffect(() => {
    if (!user?.uid) return;
    return onSnapshot(
      doc(db, "users", user.uid, "settings", "notifications"),
      (snap) => {
        if (!snap.exists()) return;
        const stored = snap.data() as Partial<NotificationPreferences>;
        setPreferences({
          defaults: { ...DEFAULT_PREFERENCES.defaults, ...stored.defaults },
          byKind: { ...DEFAULT_PREFERENCES.byKind, ...stored.byKind },
          digestOnly: stored.digestOnly ?? false,
        });
      }
    );
  }, [user?.uid]);

  const save = async (next: NotificationPreferences) => {
    if (!user?.uid) return;
    setPreferences(next);
    setSaving(true);
    try {
      await setDoc(doc(db, "users", user.uid, "settings", "notifications"), next);
    } catch (error: any) {
      toast({
        title: "Could not save",
        description: error?.message ?? "Unknown error.",
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  };

  const setKindChannel = (
    kind: NotificationKind,
    channel: "inApp" | "email" | "push",
    value: boolean
  ) =>
    save({
      ...preferences,
      byKind: {
        ...preferences.byKind,
        [kind]: { ...preferences.byKind?.[kind], [channel]: value },
      },
    });

  const visibleKinds = NOTIFICATION_KINDS.filter(
    (kind) => kind !== "sync_failed" || hasRole("admin")
  );

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div>
        <h2 className="text-2xl font-bold flex items-center gap-2">
          <BellIcon className="w-6 h-6" />
          Notifications
        </h2>
        <p className="text-muted-foreground text-sm">
          Choose what reaches you and how. These settings are yours alone.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <Smartphone className="w-4 h-4" />
            Push on this device
          </CardTitle>
          <CardDescription>
            Turn this on for each browser and phone you use. To stop them, block notifications
            for this site in your browser or phone settings.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <PushOptIn status={push.status} enabling={push.enabling} onEnable={push.enable} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div className="flex items-start justify-between gap-4">
            <div>
              <CardTitle className="text-base">Weekly digest only</CardTitle>
              <CardDescription>
                Hold {DELIVERY} notifications and send one Monday summary instead. The
                in-app inbox keeps working as normal.
              </CardDescription>
            </div>
            <Switch
              checked={preferences.digestOnly}
              onCheckedChange={(digestOnly) => save({ ...preferences, digestOnly })}
            />
          </div>
        </CardHeader>
      </Card>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">What to send</CardTitle>
          <CardDescription>
            {preferences.digestOnly
              ? `${DELIVERY[0].toUpperCase()}${DELIVERY.slice(1)} notifications are paused while the weekly digest is on.`
              : "Per event type. Unchecked boxes stay out of your way entirely."}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-1">
          <div className={`grid ${GRID_COLUMNS} gap-x-6 gap-y-1 items-center text-xs text-muted-foreground pb-2`}>
            <span />
            {CHANNELS.map((channel) => (
              <span key={channel} className="w-12 text-center">
                {CHANNEL_LABELS[channel]}
              </span>
            ))}
          </div>
          <Separator />
          {visibleKinds.map((kind) => {
            const channels = resolveChannels(kind, preferences);
            const locked = preferences.digestOnly && kind !== "weekly_digest";
            return (
              <div
                key={kind}
                className={`grid ${GRID_COLUMNS} gap-x-6 items-center py-2 border-b last:border-b-0`}
              >
                <Label htmlFor={`${kind}-inApp`} className="text-sm font-normal">
                  {NOTIFICATION_KIND_LABELS[kind]}
                </Label>
                {CHANNELS.map((channel) => (
                  <div key={channel} className="w-12 flex justify-center">
                    <Checkbox
                      id={`${kind}-${channel}`}
                      checked={channels[channel]}
                      disabled={saving || (locked && channel !== "inApp")}
                      onCheckedChange={(checked) =>
                        setKindChannel(kind, channel, checked === true)
                      }
                      aria-label={`${NOTIFICATION_KIND_LABELS[kind]} via ${channel}`}
                    />
                  </div>
                ))}
              </div>
            );
          })}
        </CardContent>
      </Card>
    </div>
  );
}
