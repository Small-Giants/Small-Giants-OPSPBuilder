import { cn } from "@/lib/utils";

/** Three stepped bars: company initiatives flowing down to team and individual goals. */
export function CascadeMark({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        "h-8 w-8 rounded-lg bg-gradient-brand-teal-turquoise flex items-center justify-center shrink-0",
        className
      )}
    >
      <svg viewBox="0 0 24 24" className="h-[60%] w-[60%]" fill="white" aria-hidden="true">
        <rect x="2" y="3" width="14" height="4" rx="2" />
        <rect x="5" y="10" width="14" height="4" rx="2" opacity="0.85" />
        <rect x="8" y="17" width="14" height="4" rx="2" opacity="0.7" />
      </svg>
    </div>
  );
}
