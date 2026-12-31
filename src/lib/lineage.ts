import type { Recipe } from "@/types/recipe";

export interface Branch {
  recipe: Recipe;
  depth: number;
}

/** Lists the whole family of a recipe, parents before their variants. A deleted root still groups its variants. */
export function familyTree(recipes: Recipe[], id: string): Branch[] {
  const byId = new Map(recipes.map(recipe => [recipe.id, recipe]));
  const variants = new Map<string, Recipe[]>();
  for (const recipe of recipes) {
    if (recipe.parentId) variants.set(recipe.parentId, [...variants.get(recipe.parentId) ?? [], recipe]);
  }

  // Imported backups can contain circular links, so both walks stop at a recipe they have already seen.
  let root = id;
  const ancestors = new Set([id]);
  for (let parent = byId.get(id)?.parentId; parent && !ancestors.has(parent); parent = byId.get(parent)?.parentId) {
    ancestors.add(parent);
    root = parent;
  }

  const tree: Branch[] = [];
  const seen = new Set<string>();
  function visit(current: string, depth: number) {
    if (seen.has(current)) return;
    seen.add(current);
    const recipe = byId.get(current);
    if (recipe) tree.push({ recipe, depth });
    for (const variant of variants.get(current) ?? []) visit(variant.id, recipe ? depth + 1 : depth);
  }
  visit(root, 0);
  return tree;
}

/** Positions for the Family sort: families by the name of their first recipe, variants below their parent. */
export function familyOrder(recipes: Recipe[]) {
  const ids = new Set(recipes.map(recipe => recipe.id));
  const heads = recipes.filter(({ parentId }) => !parentId || !ids.has(parentId)).sort((a, b) => a.name.localeCompare(b.name));
  const order = new Map<string, number>();
  for (const head of [...heads, ...recipes]) {
    if (order.has(head.id)) continue;
    for (const { recipe } of familyTree(recipes, head.id)) order.set(recipe.id, order.size);
  }
  return order;
}

const suffix = /\s*\(v(\d+)\)\s*$/i;

export function versionNumber({ recipe, depth }: Branch) {
  return Number(recipe.name.match(suffix)?.[1] ?? depth + 1);
}

/** Suggests the next free name in the family, for example "Country Loaf (v3)". */
export function nextVariantName(recipe: Recipe, recipes: Recipe[]) {
  const family = familyTree(recipes, recipe.id);
  return `${recipe.name.replace(suffix, "")} (v${Math.max(family.length, ...family.map(versionNumber)) + 1})`;
}
