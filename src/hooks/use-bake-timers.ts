import { useEffect, useState } from "react";
import { toast } from "sonner";
import { alertsEnabled, readTimers, TIMER_KEY, timersChanged, writeTimers, type BakeTimer } from "@/lib/bake-plan";
import { minute } from "@/lib/ready-time";
import type { BakingStep, Recipe } from "@/types/recipe";

export function formatCountdown(ms: number) {
  const seconds = Math.ceil(Math.max(0, ms) / 1000);
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = String(seconds % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${s}` : `${m}:${s}`;
}

function announce(timer: BakeTimer) {
  toast.success(`"${timer.stepName}" timer finished!`);
  if (!alertsEnabled()) return;
  const options = { body: `"${timer.stepName}" is done. Time for the next step!`, icon: "/pwa-icon-192.png" };
  try {
    new Notification("Step complete", options);
  } catch {
    // Mobile browsers may only support service worker notifications.
    navigator.serviceWorker?.getRegistration()
      .then(registration => registration?.showNotification("Step complete", options))
      .catch(() => {});
  }
}

function persist(next: BakeTimer[]) {
  try {
    writeTimers(next);
    return true;
  } catch {
    toast.error("Could not save timers. Check available browser storage.");
    return false;
  }
}

export function useBakeTimers() {
  const [timers, setTimers] = useState(readTimers);
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const sync = () => {
      setNow(Date.now());
      setTimers(readTimers());
    };
    const storage = (event: StorageEvent) => {
      if (event.key === TIMER_KEY || event.key === null) sync();
    };
    window.addEventListener("storage", storage);
    window.addEventListener(timersChanged, sync);
    return () => {
      window.removeEventListener("storage", storage);
      window.removeEventListener(timersChanged, sync);
    };
  }, []);

  useEffect(() => {
    if (!timers.some(timer => timer.deadline)) return;
    function tick() {
      const current = Date.now();
      setNow(current);
      const over = (timer: BakeTimer) => timer.deadline && timer.deadline <= current;
      if (!timers.some(over)) return;
      const latest = readTimers();
      const expired = latest.filter(over);
      if (!expired.length) return;
      const completed = latest.map(timer => over(timer) ? { ...timer, deadline: undefined, remainingMs: 0 } : timer);
      if (!persist(completed)) setTimers(completed);
      expired.forEach(announce);
    }
    tick();
    const interval = window.setInterval(tick, 1000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [timers]);

  function update(recipe: Recipe, step: BakingStep, action: "start" | "pause" | "reset" | "finish") {
    const all = readTimers();
    const matches = (timer: BakeTimer) => timer.recipeId === recipe.id && timer.stepId === step.id;
    const existing = all.find(matches);
    const next = all.filter(timer => !matches(timer));
    const remaining = existing?.remainingMs || step.durationMinutes * minute;
    if (action !== "reset") {
      const now = Date.now();
      next.push({
        recipeId: recipe.id, recipeName: recipe.name,
        stepId: step.id, stepName: step.name, durationMinutes: step.durationMinutes,
        remainingMs: action === "finish" ? 0
          : action === "pause" ? Math.max(0, (existing?.deadline ?? now) - now) : remaining,
        deadline: action === "start" ? now + remaining : undefined,
      });
    }
    persist(next);
  }

  function clearCompleted(id: string) {
    persist(readTimers().filter(timer => timer.recipeId !== id || timer.remainingMs > 0));
  }

  return { timers, now, update, clearCompleted };
}
