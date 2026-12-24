import type { Recipe } from "@/types/recipe";
import { familyOrder } from "./lineage";

export const totalMinutes = (recipe: Pick<Recipe, "steps">) =>
  recipe.steps.reduce((sum, step) => sum + step.durationMinutes, 0);

export function formatDuration(minutes: number) {
  const h = Math.floor(minutes / 60);
  const m = Number((minutes % 60).toFixed(2));
  if (!h) return `${m} min`;
  return m ? `${h}h ${m}m` : `${h}h`;
}

export function libraryRecipes(recipes: Recipe[], params: URLSearchParams) {
  const term = params.get("q")?.trim().toLowerCase();
  const tag = params.get("tag");
  const sortBy = params.get("sort");
  const family = sortBy === "family" ? familyOrder(recipes) : null;
  return recipes.filter(recipe => {
    if (tag && !recipe.tags.includes(tag)) return false;
    return !term || [recipe.name, ...recipe.tags].some(value => value.toLowerCase().includes(term));
  }).sort((a, b) => {
    if (family) return (family.get(a.id) ?? 0) - (family.get(b.id) ?? 0);
    if (sortBy === "duration") return totalMinutes(a) - totalMinutes(b);
    if (sortBy === "created") return Date.parse(b.createdAt) - Date.parse(a.createdAt);
    if (sortBy === "updated") return Date.parse(b.updatedAt) - Date.parse(a.updatedAt);
    return a.name.localeCompare(b.name);
  });
}

export const countLabel = (count: number, item: string) => `${count} ${item}${count === 1 ? "" : "s"}`;
