import { useCallback, useEffect, useState } from "react";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/contexts/AuthContext";
import {
  getPushStatus,
  onForegroundPush,
  showLocalNotification,
  subscribeToPush,
  syncPushToken,
  type PushStatus,
} from "@/lib/push";

/**
 * Push opt-in state for this device. With `listen`, also refreshes this device's token and shows
 * pushes that arrive while the app is open; only one mounted component (the header bell) should listen.
 */
export function usePushNotifications({ listen = false }: { listen?: boolean } = {}) {
  const { user } = useAuth();
  const userId = user?.uid;
  const { toast } = useToast();
  const [status, setStatus] = useState<PushStatus | null>(null);
  const [enabling, setEnabling] = useState(false);

  useEffect(() => {
    getPushStatus().then(setStatus);
    if (!listen || !userId) return;
    void syncPushToken(userId);
    let unsubscribe: () => void = () => undefined;
    let cancelled = false;
    onForegroundPush(({ title, body }) => toast({ title, description: body })).then((stop) => {
      if (cancelled) stop();
      else unsubscribe = stop;
    });
    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [listen, userId, toast]);

  const enable = useCallback(async () => {
    if (!userId) return;
    setEnabling(true);
    try {
      const token = await subscribeToPush(userId);
      setStatus(await getPushStatus());
      if (!token) {
        toast({
          title: "Notifications not turned on",
          description: "Allow notifications for this site in your browser or phone settings, then try again.",
          variant: "destructive",
        });
        return;
      }
      await showLocalNotification("Notifications are on", {
        body: "You'll get goal updates on this device.",
        tag: "welcome",
      });
    } finally {
      setEnabling(false);
    }
  }, [userId, toast]);

  return { status, enabling, enable };
}
