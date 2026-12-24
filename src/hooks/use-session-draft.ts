import { useEffect, useMemo, useState } from "react";
import type { z } from "zod";

// Session storage keeps work across back/forward and refresh, separate from saved recipes.
export function useSessionDraft<T>(key: string, initial: T, schema: z.ZodType<T>) {
  const [restored] = useState(() => {
    try {
      const raw = sessionStorage.getItem(key);
      if (raw) return schema.parse(JSON.parse(raw));
    } catch {
      // A stale draft must never prevent access to the saved recipe.
    }
    return null;
  });
  const [value, setValue] = useState<T>(restored ?? initial);
  const [failed, setFailed] = useState(false);
  const [original] = useState(() => JSON.stringify(initial));
  const serialized = useMemo(() => JSON.stringify(value), [value]);
  const changed = serialized !== original;

  function clear() {
    try {
      sessionStorage.removeItem(key);
    } catch {
      // The recipe itself uses a separate store.
    }
  }

  useEffect(() => {
    try {
      if (changed) sessionStorage.setItem(key, serialized);
      else sessionStorage.removeItem(key);
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, [key, changed, serialized]);

  return { value, setValue, changed, restored: !!restored && changed, failed, clear };
}
