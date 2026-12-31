import { z } from "zod";
import type { Recipe } from "@/types/recipe";
import { makeSchedule, type ReadyTime } from "./ready-time";

export const planKey = (id: string) => "bread-planner-plan:" + id;
export const TIMER_KEY = "bread-planner-timers";
export const MUTE_KEY = "bread-planner-mute-alerts";

export function alertsEnabled() {
  try {
    return "Notification" in window && Notification.permission === "granted" && localStorage.getItem(MUTE_KEY) !== "true";
  } catch {
    return false;
  }
}

export const scales = [0.5, 1, 1.5, 2, 3];
export interface BakePlan { target?: ReadyTime; scale: number }

export function readPlan(id: string): BakePlan {
  try {
    const plan = JSON.parse(localStorage.getItem(planKey(id)) ?? "{}");
    const scale = scales.includes(plan.scale) ? plan.scale : 1;
    const target = plan.target && makeSchedule([], plan.target) ? plan.target : undefined;
    return { target, scale };
  } catch {
    return { scale: 1 };
  }
}

const TimerSchema = z.object({
  recipeId: z.string(),
  recipeName: z.string(),
  stepId: z.string(),
  stepName: z.string(),
  durationMinutes: z.number().nonnegative(),
  remainingMs: z.number().nonnegative(),
  deadline: z.number().optional(),
});

export type BakeTimer = z.infer<typeof TimerSchema>;
export const timersChanged = "bread-planner-timers-changed";

export function readTimers(): BakeTimer[] {
  try {
    const raw = JSON.parse(localStorage.getItem(TIMER_KEY) ?? "[]");
    return z.array(TimerSchema).parse(raw);
  } catch {
    return [];
  }
}

export function writeTimers(timers: BakeTimer[]) {
  if (timers.length) localStorage.setItem(TIMER_KEY, JSON.stringify(timers));
  else localStorage.removeItem(TIMER_KEY);
  window.dispatchEvent(new Event(timersChanged));
}

// A deletion or duration edit must not leave a timer counting down for the old step.
export function reconcileTimers(id: string, recipe?: Recipe) {
  const timers = readTimers();
  if (!timers.some(timer => timer.recipeId === id)) return;
  const next = timers.flatMap(timer => {
    if (timer.recipeId !== id) return [timer];
    const step = recipe?.steps.find(step => step.id === timer.stepId);
    if (!step || step.durationMinutes !== timer.durationMinutes) return [];
    return [{ ...timer, stepName: step.name, recipeName: recipe.name }];
  });
  if (next.length === timers.length && next.every((timer, index) =>
    timer.recipeName === timers[index].recipeName && timer.stepName === timers[index].stepName)) return;
  try {
    writeTimers(next);
  } catch {
    // The recipe write already succeeded. A read-only timer store cannot undo it.
  }
}
