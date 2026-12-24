import { useEffect, useState } from "react";
import { toast } from "sonner";
import { getRecipes, STORAGE_KEY } from "@/lib/storage";

export function useRecipes() {
  const [recipes, setRecipes] = useState(getRecipes);
  function refresh() {
    const next = getRecipes();
    setRecipes(next);
    return next;
  }
  useEffect(() => {
    function sync(event: StorageEvent) {
      if (event.key !== STORAGE_KEY && event.key !== null) return;
      try {
        refresh();
      } catch {
        toast.error("Could not refresh recipes. Check your browser storage.");
      }
    }
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, []);
  return { recipes, refresh };
}
