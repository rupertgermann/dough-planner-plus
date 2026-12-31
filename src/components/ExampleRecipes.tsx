import { Check, Plus } from "lucide-react";
import { toast } from "sonner";
import { DEMO_RECIPES } from "@/lib/demo-recipes";
import { countLabel, formatDuration, totalMinutes } from "@/lib/recipe";
import { addMissingRecipes } from "@/lib/storage";
import type { Recipe } from "@/types/recipe";
import { BreadArt } from "./BreadArt";
import { Button } from "./ui/button";

export default function ExampleRecipes({ recipes, onAdded }: { recipes: Recipe[]; onAdded: () => void }) {
  const available = DEMO_RECIPES.filter(example => !recipes.some(recipe =>
    recipe.id === example.id || recipe.name.trim().toLowerCase() === example.name.toLowerCase()));

  function add(selection: typeof DEMO_RECIPES) {
    try {
      const { added } = addMissingRecipes(selection, true);
      if (added) toast.success(added === 1 ? `Added ${selection[0].name}` : `Added ${countLabel(added, "example recipe")}`);
      onAdded();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not add examples.");
    }
  }

  return available.length ? (
    <>
      <ul className="-mx-1 min-h-0 divide-y overflow-y-auto overscroll-contain px-1">
        {available.map(recipe => (
          <li key={recipe.id} className="flex items-center gap-3 py-3">
            <BreadArt recipe={recipe} className="h-14 w-[4.5rem] shrink-0 rounded-md max-[360px]:hidden" />
            <div className="min-w-0 flex-1">
              <p className="font-medium leading-tight">{recipe.name}</p>
              <p className="mt-1 text-xs tabular-nums text-muted-foreground">{formatDuration(totalMinutes(recipe))} · {countLabel(recipe.steps.length, "step")}</p>
            </div>
            <Button size="sm" variant="outline" className="max-[360px]:[&_svg]:hidden" aria-label={`Add ${recipe.name}`} onClick={() => add([recipe])}>
              <Plus /> Add
            </Button>
          </li>
        ))}
      </ul>
      {available.length > 1 && <Button onClick={() => add(available)}>Add all {available.length} recipes</Button>}
    </>
  ) : (
    <p className="flex items-center gap-2 text-sm text-success"><Check size={18} /> All examples are in your library.</p>
  );
}
