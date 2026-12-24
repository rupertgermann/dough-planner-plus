export interface Ingredient {
  id: string;
  name: string;
  amount: string;
  unit: string;
  percentage?: string;
}

export interface BakingStep {
  id: string;
  name: string;
  durationMinutes: number;
  instructions: string;
}

export interface BakeLogEntry {
  id: string;
  date: string;
  rating: number; // 1-5
  notes: string;
  changes: string;
  crumbRating?: number; // 1-5
  crustColor?: string;
  ovenSpring?: number; // 1-5
  photos?: string[]; // base64 data URLs (resized)
}

export const ILLUSTRATIONS = ["boule", "brioche", "focaccia", "rye", "baguette", "rolls", "bagels", "croissants", "flatbread"] as const;
export type Illustration = typeof ILLUSTRATIONS[number];
export type RecipeCover =
  | { kind: "illustration"; id: Illustration }
  | { kind: "image"; data: string; prompt?: string };

// Keep a compact crop in the same local record and backup as the recipe.
export const MAX_COVER_LENGTH = 180_000;

export interface Recipe {
  id: string;
  name: string;
  cover?: RecipeCover;
  description: string;
  notes: string;
  tags: string[];
  ingredients: Ingredient[];
  steps: BakingStep[];
  bakeLog: BakeLogEntry[];
  parentId?: string; // the recipe this variant was made from
  forkNote?: string; // what the variant changes and why
  createdAt: string;
  updatedAt: string;
}

export type RecipeDraft = Pick<Recipe, "name" | "cover" | "description" | "notes" | "tags" | "ingredients" | "steps">;

export const PRESET_TAGS = [
  "Sourdough",
  "Enriched",
  "Flatbread",
  "Whole Grain",
  "Rye",
  "Quick Bread",
  "Rolls",
  "Sweet",
] as const;
