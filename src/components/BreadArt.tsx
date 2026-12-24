import { useState } from "react";
import { art, automatic } from "@/lib/bread-art";
import { ILLUSTRATIONS, type Recipe } from "@/types/recipe";
import { cn } from "@/lib/utils";

type CoverRecipe = Pick<Recipe, "name" | "tags" | "cover">;

export function BreadArt({ recipe, className }: { recipe: CoverRecipe; className?: string }) {
  const [unreadable, setUnreadable] = useState<string>();
  const id = recipe.cover?.kind === "illustration" ? recipe.cover.id : automatic(recipe);
  const position = ILLUSTRATIONS.indexOf(id);
  const image = recipe.cover?.kind === "image" ? recipe.cover.data : undefined;
  return (
    <span aria-hidden className={cn("relative grid place-items-center overflow-hidden", className)} style={{ backgroundColor: `hsl(var(--${art[id].paper}))` }}>
      {image && image !== unreadable ? (
        <img src={image} alt="" decoding="async" className="absolute inset-0 size-full object-cover" onError={() => setUnreadable(image)} />
      ) : (
        <span className="aspect-[4/3] h-[76%] max-w-[88%] bg-[url('/art/breads.webp')] bg-[length:300%_300%] bg-no-repeat"
          style={{ backgroundPosition: `${position % 3 * 50}% ${Math.floor(position / 3) * 50}%` }} />
      )}
    </span>
  );
}
