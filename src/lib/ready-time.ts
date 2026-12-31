import type { BakingStep } from "@/types/recipe";

export interface ReadyTime {
  date: string;
  time: string;
}

export const minute = 60_000;

export function localTime(instant: Date): ReadyTime {
  const two = (n: number) => String(n).padStart(2, "0");
  const date = [String(instant.getFullYear()).padStart(4, "0"), two(instant.getMonth() + 1), two(instant.getDate())].join("-");
  return { date, time: `${two(instant.getHours())}:${two(instant.getMinutes())}` };
}

export function defaultReadyTime(duration = 0) {
  // Leave room to start even for an overnight dough. Round up to a quarter hour.
  const earliest = Date.now() + Math.max(360, duration + 5) * minute;
  const rounded = new Date(Math.ceil(earliest / (15 * minute)) * 15 * minute);
  return localTime(Number.isFinite(rounded.getTime()) ? rounded : new Date());
}

export function makeSchedule(steps: BakingStep[], { date, time }: ReadyTime) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(time)) return null;
  const ready = new Date(`${date}T${time}`);
  if (!Number.isFinite(ready.getTime())) return null;
  // Date silently rolls invalid dates and missing hours during a clock change forward.
  const actual = localTime(ready);
  if (actual.date !== date || actual.time !== time) return null;

  let cursor = ready.getTime();
  const entries = steps.slice().reverse().map(step => {
    cursor -= step.durationMinutes * minute;
    return { step, start: new Date(cursor) };
  }).reverse();
  if (!Number.isFinite(new Date(cursor).getTime())) return null;
  return { ready, start: new Date(cursor), entries };
}

export function clockTime(date: Date) {
  return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

export function dayLabel(date: Date) {
  return date.toLocaleDateString([], {
    weekday: "short", day: "numeric", month: "short",
    year: date.getFullYear() === new Date().getFullYear() ? undefined : "numeric",
  });
}
