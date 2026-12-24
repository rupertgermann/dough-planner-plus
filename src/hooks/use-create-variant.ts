import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { createVariant } from "@/lib/storage";
import { useLibraryPath } from "./use-library-path";

/** Returns a function that saves a variant and opens it in the editor. */
export function useCreateVariant() {
  const navigate = useNavigate();
  const library = useLibraryPath();
  return (...details: Parameters<typeof createVariant>) => {
    try {
      const variant = createVariant(...details);
      if (!variant) throw new Error("This recipe is no longer in your library.");
      toast.success(`Created "${variant.name}"`);
      navigate(`/recipe/${variant.id}`, { state: { library } });
    } catch (error) {
      toast.error((error as Error)?.name === "QuotaExceededError" ? "Storage is full. Free up some space and try again."
        : error instanceof Error ? error.message : "Could not create the variant.");
    }
  };
}
