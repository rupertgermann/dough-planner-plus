import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Bell, BellRing, Check, Clock3, Pause, Play, RotateCcw, Timer } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { TimerTray } from "@/components/TimerTray";
import { useLibraryPath } from "@/hooks/use-library-path";
import { useBakeTimers, formatCountdown } from "@/hooks/use-bake-timers";
import { formatDuration, totalMinutes } from "@/lib/recipe";
import { alertsEnabled, MUTE_KEY } from "@/lib/bake-plan";
import { clockTime, dayLabel, defaultReadyTime, localTime, makeSchedule, minute, type ReadyTime } from "@/lib/ready-time";
import { cn } from "@/lib/utils";
import type { Recipe } from "@/types/recipe";

function NotificationButton() {
  const [enabled, setEnabled] = useState(alertsEnabled);
  if (!("Notification" in window)) return null;

  async function toggle() {
    try {
      if (!enabled && Notification.permission !== "granted" && await Notification.requestPermission() !== "granted") {
        toast.error("Allow notifications in your browser settings to get timer alerts.");
        return;
      }
      localStorage.setItem(MUTE_KEY, String(enabled));
      setEnabled(!enabled);
      toast.success(enabled ? "Timer alerts disabled." : "Notifications enabled!");
    } catch {
      toast.error("This browser could not update timer alerts.");
    }
  }

  return (
    <Button size="sm" variant="ghost" className={cn("-mr-2 text-muted-foreground max-[390px]:w-10 max-[390px]:p-0", enabled && "text-success")}
      aria-label={enabled ? "Alerts on, disable timer alerts" : "Enable timer alerts"} aria-pressed={enabled}
      title={enabled ? "Turn off timer notifications" : "Get a notification when a step timer finishes"} onClick={toggle}>
      {enabled ? <BellRing /> : <Bell />}<span className="max-[390px]:hidden">{enabled ? "Alerts on" : "Timer alerts"}</span>
    </Button>
  );
}

interface ScheduleProps {
  recipe: Recipe;
  target?: ReadyTime;
  onTargetChange: (value: ReadyTime) => void;
}

export function BakingSchedule({ recipe, target, onTargetChange }: ScheduleProps) {
  const library = useLibraryPath();
  const duration = totalMinutes(recipe);
  const [initial] = useState(() => defaultReadyTime(duration));
  const [incomplete, setIncomplete] = useState<ReadyTime>();
  const ready = incomplete ?? target ?? initial;
  const schedule = useMemo(() => makeSchedule(recipe.steps, ready), [recipe.steps, ready]);
  const { timers, now, update, clearCompleted } = useBakeTimers();
  const byStep = new Map(timers.filter(timer => timer.recipeId === recipe.id).map(timer => [timer.stepId, timer]));
  const started = byStep.size > 0;
  const completed = Array.from(byStep.values()).filter(timer => timer.remainingMs === 0).length;
  const active = byStep.size > completed;
  const past = schedule && schedule.start.getTime() < Date.now() - minute && !started;

  function changeReady(next: ReadyTime) {
    if (!makeSchedule([], next)) {
      setIncomplete(next);
      return;
    }
    setIncomplete(undefined);
    onTargetChange(next);
  }

  function fromNow(index = 0) {
    const remaining = totalMinutes({ steps: recipe.steps.slice(index) });
    const end = new Date((Math.ceil(Date.now() / minute) + remaining) * minute);
    if (Number.isFinite(end.getTime())) changeReady(localTime(end));
  }

  return (
    <section id="schedule" tabIndex={-1} className="panel scroll-mt-5" aria-labelledby="schedule-heading">
      <TimerTray timers={timers.filter(timer => timer.recipeId !== recipe.id)} now={now} />
      <div className="section-head">
        <h2 id="schedule-heading" className="flex-1">Baking schedule</h2>
        {duration > 0 && <NotificationButton />}
      </div>
      {!recipe.steps.length ? (
        <div className="mt-4 text-sm">
          <p className="mb-2 text-muted-foreground">No steps defined yet.</p>
          <Link className="inline-link min-h-9" to={`/recipe/${recipe.id}#step-0-name`} state={{ library }}>Add baking steps →</Link>
        </div>
      ) : (
        <>
          {duration > 0 ? (
            <div className="mb-5 mt-4 rounded-md bg-muted p-3 sm:p-4 print:hidden">
              <div className="flex flex-wrap gap-2 sm:gap-3">
                <label className="field flex-[1.25_1_9.75rem]">Ready date
                  <Input type="date" value={ready.date} required className="px-2 sm:px-3"
                    aria-invalid={!!incomplete && (!ready.date || !!ready.time)} aria-describedby={incomplete ? "schedule-error" : undefined} onChange={(event) => changeReady({ ...ready, date: event.target.value })} />
                </label>
                <label className="field flex-[1_1_7.5rem]">Ready time
                  <Input type="time" value={ready.time} required className="px-2 sm:px-3"
                    aria-invalid={!!incomplete && (!ready.time || !!ready.date)} aria-describedby={incomplete ? "schedule-error" : undefined} onChange={(event) => changeReady({ ...ready, time: event.target.value })} />
                </label>
              </div>
              <div className="mt-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-sm">
                <div role="status" className="flex flex-wrap items-center gap-x-1.5">
                  {schedule ? <>
                    <span className="text-muted-foreground">Start</span>
                    <strong className="font-semibold">{dayLabel(schedule.start)}</strong>
                    <span className="font-semibold tabular-nums">{clockTime(schedule.start)}</span>
                  </> : <span id="schedule-error" className="text-destructive">Choose a valid date and time.</span>}
                </div>
                <button className="inline-link min-h-8" onClick={() => fromNow()}>Plan from now</button>
              </div>
              {past && <p className="mt-1 text-sm text-warning">This bake would need to start in the past.</p>}
            </div>
          ) : (
            <p className="my-4 text-sm text-muted-foreground">
              <Link to={`/recipe/${recipe.id}#step-0-duration`} state={{ library }} className="inline-link">Add step durations</Link> to plan a ready time.
            </p>
          )}
          {schedule && duration > 0 && (
            <p className="hidden print:my-2 print:block">
              Start {dayLabel(schedule.start)} at {clockTime(schedule.start)} · Ready {dayLabel(schedule.ready)} at {clockTime(schedule.ready)}
            </p>
          )}
          <ol className="mt-3" aria-label="Baking steps">
            {recipe.steps.map((step, index) => {
              const timer = byStep.get(step.id);
              const running = Boolean(timer?.deadline);
              const done = timer?.remainingMs === 0;
              const start = duration ? schedule?.entries[index]?.start : undefined;
              const previous = schedule?.entries[index - 1]?.start;
              const newDay = start && (!previous || start.toDateString() !== previous.toDateString());
              const remaining = timer?.deadline ? timer.deadline - now : timer?.remainingMs;
              return (
                <li key={step.id} id={`timer-${encodeURIComponent(step.id)}`} tabIndex={-1} className="scroll-mt-5 break-inside-avoid">
                  {newDay && (
                    <div className="mb-2 mt-4 flex items-center gap-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground print:my-1">
                      {dayLabel(start)} <span className="h-px flex-1 bg-border" />
                    </div>
                  )}
                  <div className={cn("flex items-start gap-3 py-3 print:py-1", running && "text-primary")}>
                    <button className="group -m-1.5 grid size-10 shrink-0 place-items-center rounded-full"
                      title={done ? "Mark incomplete" : "Mark complete"} aria-label={`Complete step ${index + 1}, ${step.name}`}
                      aria-pressed={done} onClick={() => {
                        if (!target && !started && schedule && duration > 0) fromNow(index + 1);
                        update(recipe, step, done ? "reset" : "finish");
                      }}>
                      <span className={cn("grid size-7 place-items-center rounded-full border text-xs font-semibold tabular-nums group-hover:border-primary",
                        done ? "border-success bg-success text-background" : running ? "border-primary bg-accent" : "border-input text-muted-foreground")}>
                        {done ? <Check size={16} /> : <>
                          <span className="group-hover:hidden group-focus-visible:hidden">{index + 1}</span>
                          <Check size={16} className="hidden text-primary group-hover:block group-focus-visible:block" />
                        </>}
                      </span>
                    </button>
                    <span className="hidden print:block print:w-4">{index + 1}.</span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
                        <div className="min-w-[7.75rem] flex-1 print:flex print:items-baseline print:gap-3">
                          {start && <time dateTime={start.toISOString()} className="text-[13px] font-semibold tabular-nums text-primary print:min-w-[5rem]">{clockTime(start)}</time>}
                          <h3 id={`step-${index}`} className={cn("font-semibold leading-snug", done && "text-muted-foreground line-through print:no-underline print:[text-decoration:none]")}>{step.name}</h3>
                        </div>
                        {step.durationMinutes > 0 && (
                          <div className="flex flex-wrap items-center gap-2 max-[380px]:mt-1">
                            <span className={cn("text-[13px] tabular-nums text-muted-foreground", timer && "hidden print:block")}>{formatDuration(step.durationMinutes)}</span>
                            {done ? <span className="text-sm font-medium text-success print:hidden">Done</span> : <>
                              {timer && <span role="timer" className="font-semibold tabular-nums print:hidden">{formatCountdown(remaining)}</span>}
                              <Button size="sm" variant={running ? "secondary" : "outline"} className="h-9 gap-1.5 px-2.5 text-[13px] [&_svg]:size-3.5"
                                title={`${running ? "Pause" : timer ? "Resume" : "Start"} timer for ${step.name}`}
                                aria-describedby={`step-${index}`}
                                onClick={() => {
                                  if (!target && !started && schedule) fromNow(index);
                                  update(recipe, step, running ? "pause" : "start");
                                }}>
                                {running ? <Pause /> : <Play />}
                                {running ? "Pause" : timer ? "Resume" : "Start"}
                              </Button>
                            </>}
                            {timer && (
                              <Button size="icon" variant="ghost" className="size-9" aria-label="Reset" title="Reset timer"
                                aria-describedby={`step-${index}`} onClick={() => update(recipe, step, "reset")}><RotateCcw /></Button>
                            )}
                          </div>
                        )}
                      </div>
                      {step.instructions && step.instructions !== step.name && (
                        <p className="mt-1 whitespace-pre-line text-sm leading-relaxed text-muted-foreground print:mt-0 print:text-xs">{step.instructions}</p>
                      )}
                    </div>
                  </div>
                </li>
              );
            })}
          </ol>
          {duration > 0 && schedule && (
            <div className="mt-3 flex flex-wrap items-center gap-2 border-t pt-4 text-sm font-medium text-success print:mt-1 print:pt-1">
              <Clock3 size={18} /> Bread ready
              <span className="ml-auto font-semibold tabular-nums">{dayLabel(schedule.ready)} · {clockTime(schedule.ready)}</span>
            </div>
          )}
          {!started && <p className="mt-3 text-xs text-muted-foreground print:hidden">Select a step number to mark it done.</p>}
          {completed > 0 && <div className="mt-2 flex flex-wrap items-center justify-between gap-x-2 text-sm print:hidden">
            <span role="status" className={completed === recipe.steps.length ? "font-semibold text-success" : "text-muted-foreground"}>
              {completed === recipe.steps.length ? "All steps complete" : `${completed} of ${recipe.steps.length} steps done`}
            </span>
            <button className="inline-link min-h-9" onClick={() => clearCompleted(recipe.id)}>Clear completed</button>
          </div>}
          {active && <p className="mt-3 flex items-start gap-2 text-xs text-muted-foreground print:hidden">
            <Timer size={15} /> Keep the app open for timer alerts. Timers resume if you reload.
          </p>}
        </>
      )}
    </section>
  );
}
