import { Timer } from "lucide-react";
import { Link } from "react-router-dom";
import { useLibraryPath } from "@/hooks/use-library-path";
import { formatCountdown, useBakeTimers } from "@/hooks/use-bake-timers";
import type { BakeTimer } from "@/lib/bake-plan";

// On recipe pages the schedule owns the clock. Keep it alive everywhere else too.
export function BackgroundTimers() {
  const { timers, now } = useBakeTimers();
  return <TimerTray timers={timers} now={now} />;
}

export function TimerTray({ timers, now }: { timers: BakeTimer[]; now: number }) {
  const library = useLibraryPath();
  const active = timers.filter(timer => timer.deadline || timer.remainingMs > 0);
  if (!active.length) return null;
  return (
    <nav aria-label="Active timers" className="flex flex-wrap justify-center gap-1 border-b bg-accent px-3 py-1 text-accent-foreground print:hidden">
      {active.map(timer => (
        <Link key={JSON.stringify([timer.recipeId, timer.stepId])} to={`/timetable/${timer.recipeId}#timer-${encodeURIComponent(timer.stepId)}`} state={{ library }}
          className="inline-flex min-h-10 max-w-full items-center gap-2 rounded-md px-3 text-sm hover:underline">
          <Timer size={16} />
          <span className="truncate">{timer.recipeName} · {timer.stepName}</span>
          <span className="shrink-0 font-semibold tabular-nums">
            {timer.deadline ? formatCountdown(timer.deadline - now) : `Paused · ${formatCountdown(timer.remainingMs)}`}
          </span>
        </Link>
      ))}
    </nav>
  );
}
