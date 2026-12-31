import type { Illustration, Recipe } from "@/types/recipe";

type CoverRecipe = Pick<Recipe, "name" | "tags" | "cover">;

// The order of ILLUSTRATIONS follows the rows of the local three-by-three sheet.
export const art = {
  boule: { label: "Boule", paper: "oat" },
  brioche: { label: "Brioche", paper: "clay" },
  focaccia: { label: "Focaccia", paper: "sage" },
  rye: { label: "Rye loaf", paper: "sage" },
  baguette: { label: "Baguette", paper: "clay" },
  rolls: { label: "Rolls", paper: "butter" },
  bagels: { label: "Bagels", paper: "oat" },
  croissants: { label: "Croissants", paper: "butter" },
  flatbread: { label: "Flatbread", paper: "sage" },
};

const matches: [Illustration, RegExp][] = [
  ["focaccia", /focaccia/i],
  ["brioche", /brioche|challah|braid|zopf/i],
  ["bagels", /bagel/i],
  ["croissants", /croissant|pastry/i],
  ["flatbread", /naan|pita|flatbread|pizza|tortilla/i],
  ["rye", /rye|pumpernickel|tin loaf|whole grain|banana|seeded/i],
  ["baguette", /baguette|ciabatta|ficelle/i],
  ["rolls", /rolls?|buns?|milk bread|muffin|enriched|sweet/i],
];

export function automatic({ name, tags }: CoverRecipe): Illustration {
  return matches.find(([, pattern]) => pattern.test(name))?.[0]
    ?? matches.find(([, pattern]) => tags.some(tag => pattern.test(tag)))?.[0] ?? "boule";
}
