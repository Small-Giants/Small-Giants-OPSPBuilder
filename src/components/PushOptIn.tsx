import { Bell, BellOff, Loader2, Share, SquarePlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { APP_NAME } from "@/lib/brand";
import type { PushStatus } from "@/lib/push";

interface PushOptInProps {
  status: PushStatus | null;
  enabling: boolean;
  onEnable: () => void;
}

/** What to show for each push state: a button, Add to Home Screen steps on iPhone, or why it can't work. */
export default function PushOptIn({ status, enabling, onEnable }: PushOptInProps) {
  if (status === null) return null;

  if (status === "granted") {
    return (
      <p className="flex items-center gap-2 text-sm text-green-700 dark:text-green-400">
        <Bell className="w-4 h-4" /> Notifications are on for this device.
      </p>
    );
  }

  if (status === "needs-install") {
    return (
      <div className="space-y-2 text-sm text-muted-foreground">
        <p className="font-medium text-foreground">Get notifications on your iPhone</p>
        <ol className="space-y-1.5 list-decimal pl-5">
          <li>
            Tap the Share button <Share className="inline w-4 h-4 -mt-1" aria-label="Share" /> in Safari.
          </li>
          <li>
            Choose <strong>Add to Home Screen</strong> <SquarePlus className="inline w-4 h-4 -mt-1" aria-hidden />.
          </li>
          <li>Open {APP_NAME} from your Home Screen and turn on notifications here.</li>
        </ol>
        <p className="text-xs">Requires iOS 16.4 or later.</p>
      </div>
    );
  }

  if (status === "unsupported") {
    return (
      <p className="flex items-start gap-2 text-sm text-muted-foreground">
        <BellOff className="w-4 h-4 mt-0.5 shrink-0" />
        This browser can't receive notifications. Try Chrome, Edge, Firefox or Safari.
      </p>
    );
  }

  if (status === "denied") {
    return (
      <p className="flex items-start gap-2 text-sm text-muted-foreground">
        <BellOff className="w-4 h-4 mt-0.5 shrink-0" />
        Notifications are blocked. Allow them for this site in your browser or phone settings.
      </p>
    );
  }

  return (
    <div className="space-y-2">
      <p className="text-sm text-muted-foreground">
        Get goal assignments, check-in reminders and at-risk alerts, even when {APP_NAME} is closed.
      </p>
      <Button size="sm" onClick={onEnable} disabled={enabling}>
        {enabling ? <Loader2 className="w-4 h-4 mr-1 animate-spin" /> : <Bell className="w-4 h-4 mr-1" />}
        {enabling ? "Setting up…" : "Turn on notifications"}
      </Button>
    </div>
  );
}
