import { ILLUSTRATIONS, MAX_COVER_LENGTH, type Recipe, type RecipeCover } from "@/types/recipe";
import { z } from "zod";
import { planKey, reconcileTimers } from "./bake-plan";
import { generationPrompt } from "./image-generation";

export const STORAGE_KEY = "bread-planner-recipes";
const SEEDED_KEY = "bread-planner-seeded";

const SAMPLE_RECIPES: Recipe[] = [
  {
    id: "demo-sourdough",
    name: "Classic Sourdough",
    description: "A crusty, tangy sourdough with an open crumb. Perfect weekend bake using a mature levain.",
    notes: "## Notes\n\n- Use a mature levain.\n- Steam well for the first 20 minutes.\n- Best baked straight from the fridge after the cold retard.",
    tags: ["Sourdough"],
    bakeLog: [],
    ingredients: [
      { id: "i1", name: "Bread flour", amount: "500", unit: "g" },
      { id: "i2", name: "Water", amount: "375", unit: "g" },
      { id: "i3", name: "Sourdough starter", amount: "100", unit: "g" },
      { id: "i4", name: "Salt", amount: "10", unit: "g" },
    ],
    steps: [
      { id: "s1", name: "Autolyse", durationMinutes: 60, instructions: "Mix flour and water. Rest covered." },
      { id: "s2", name: "Add starter & salt", durationMinutes: 5, instructions: "Incorporate starter and salt with pinch-and-fold." },
      { id: "s3", name: "Bulk fermentation", durationMinutes: 240, instructions: "Stretch and fold every 30 min for the first 2 hours, then rest." },
      { id: "s4", name: "Pre-shape", durationMinutes: 20, instructions: "Gently shape into a round and bench rest." },
      { id: "s5", name: "Final shape", durationMinutes: 10, instructions: "Shape into a batard or boule and place in banneton." },
      { id: "s6", name: "Cold retard", durationMinutes: 720, instructions: "Refrigerate overnight (10-14 hours)." },
      { id: "s7", name: "Bake", durationMinutes: 45, instructions: "Bake in Dutch oven at 250°C lid on 20 min, lid off 25 min." },
    ],
    createdAt: "2026-03-01T10:00:00.000Z",
    updatedAt: "2026-03-01T10:00:00.000Z",
  },
  {
    id: "demo-focaccia",
    name: "Overnight Focaccia",
    description: "Pillowy, olive-oil-drenched focaccia with a crispy golden bottom. No kneading required.",
    notes: "## Notes\n\n- Generous olive oil is part of the texture, not just a garnish.\n- Dimple the dough gently to avoid degassing it completely.",
    tags: ["Flatbread"],
    bakeLog: [],
    ingredients: [
      { id: "i5", name: "All-purpose flour", amount: "500", unit: "g" },
      { id: "i6", name: "Water", amount: "400", unit: "g" },
      { id: "i7", name: "Olive oil", amount: "60", unit: "ml" },
      { id: "i8", name: "Instant yeast", amount: "3", unit: "g" },
      { id: "i9", name: "Salt", amount: "10", unit: "g" },
      { id: "i10", name: "Flaky sea salt", amount: "5", unit: "g" },
    ],
    steps: [
      { id: "s8", name: "Mix dough", durationMinutes: 10, instructions: "Combine flour, water, yeast, salt. Stir until shaggy." },
      { id: "s9", name: "Overnight rise", durationMinutes: 720, instructions: "Cover and refrigerate 12-18 hours." },
      { id: "s10", name: "Oil the pan", durationMinutes: 5, instructions: "Pour olive oil into a sheet pan, transfer dough." },
      { id: "s11", name: "Second rise", durationMinutes: 120, instructions: "Let dough come to room temp and spread in pan." },
      { id: "s12", name: "Dimple & top", durationMinutes: 5, instructions: "Dimple with fingers, drizzle oil, sprinkle flaky salt." },
      { id: "s13", name: "Bake", durationMinutes: 25, instructions: "Bake at 220°C until golden and crispy." },
    ],
    createdAt: "2026-03-02T10:00:00.000Z",
    updatedAt: "2026-03-02T10:00:00.000Z",
  },
  {
    id: "demo-brioche",
    name: "French Brioche",
    description: "Rich, buttery brioche with a tender crumb. Great for toast, French toast, or burger buns.",
    notes: "## Notes\n\n- Keep the butter cold when mixing.\n- Chill the dough before shaping if it becomes too soft.",
    tags: ["Enriched", "Sweet"],
    bakeLog: [],
    ingredients: [
      { id: "i11", name: "Bread flour", amount: "500", unit: "g" },
      { id: "i12", name: "Eggs", amount: "5", unit: "large" },
      { id: "i13", name: "Butter (cold)", amount: "200", unit: "g" },
      { id: "i14", name: "Sugar", amount: "60", unit: "g" },
      { id: "i15", name: "Salt", amount: "10", unit: "g" },
      { id: "i16", name: "Instant yeast", amount: "7", unit: "g" },
      { id: "i17", name: "Milk", amount: "60", unit: "ml" },
    ],
    steps: [
      { id: "s14", name: "Mix dough", durationMinutes: 15, instructions: "Combine flour, eggs, sugar, yeast, salt, milk. Knead until smooth." },
      { id: "s15", name: "Add butter", durationMinutes: 15, instructions: "Incorporate cold butter cubes gradually until silky and elastic." },
      { id: "s16", name: "Bulk fermentation", durationMinutes: 120, instructions: "Cover and rise at room temperature until doubled." },
      { id: "s17", name: "Chill dough", durationMinutes: 480, instructions: "Punch down, wrap, and refrigerate overnight." },
      { id: "s18", name: "Shape", durationMinutes: 15, instructions: "Divide and shape into rolls or loaf form." },
      { id: "s19", name: "Final proof", durationMinutes: 90, instructions: "Proof until puffy and jiggly." },
      { id: "s20", name: "Egg wash & bake", durationMinutes: 30, instructions: "Brush with egg wash. Bake at 180°C until deep golden." },
    ],
    createdAt: "2026-03-03T10:00:00.000Z",
    updatedAt: "2026-03-03T10:00:00.000Z",
  },
];

const DateSchema = z.string().refine((value) => Number.isFinite(Date.parse(value)), "Invalid date");

const DraftStepSchema = z.object({
  id: z.string().min(1), name: z.string(),
  durationMinutes: z.number().finite(), instructions: z.string(),
});

const CoverSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("illustration"), id: z.enum(ILLUSTRATIONS) }),
  z.object({
    kind: z.literal("image"),
    data: z.string().max(MAX_COVER_LENGTH).regex(/^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/),
    prompt: generationPrompt.optional(),
  }),
]);

const RecipeSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  cover: CoverSchema.optional(),
  description: z.string(),
  notes: z.string().default(""),
  tags: z.array(z.string()),
  ingredients: z.array(z.object({
    id: z.string().min(1), name: z.string(), amount: z.string(), unit: z.string(),
    percentage: z.string().optional(),
  })),
  steps: z.array(DraftStepSchema.extend({ durationMinutes: z.number().finite().nonnegative() })),
  bakeLog: z.array(z.object({
    id: z.string().min(1), date: DateSchema, rating: z.number().finite(),
    notes: z.string(), changes: z.string(), crumbRating: z.number().finite().optional(),
    crustColor: z.string().optional(), ovenSpring: z.number().finite().optional(),
    photos: z.array(z.string()).optional(),
  })).default([]),
  // A damaged link should never lock a baker out of their library.
  parentId: z.string().min(1).optional().catch(undefined),
  forkNote: z.string().optional().catch(undefined),
  createdAt: DateSchema,
  updatedAt: DateSchema,
});

// A damaged thumbnail should never lock a baker out of their library.
const librarySchema = z.array(RecipeSchema.extend({ cover: CoverSchema.optional().catch(undefined) }));

export const DraftSchema = RecipeSchema.pick({
  name: true, cover: true, description: true, notes: true, tags: true, ingredients: true, steps: true,
}).extend({ name: z.string(), steps: z.array(DraftStepSchema) });

export class RecipeStorageError extends Error {
  constructor() {
    super("Your saved data has been preserved. Check that the browser allows site storage, then retry. If your library is damaged, you can open a backup in another browser.");
    this.name = "RecipeStorageError";
  }
}

export function getRecipes(): Recipe[] {
  try {
    const data = localStorage.getItem(STORAGE_KEY);
    const recipes = data === null ? [] : librarySchema.parse(JSON.parse(data)) as Recipe[];
    if (!localStorage.getItem(SEEDED_KEY)) {
      if (data === null || recipes.length === 0) {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(SAMPLE_RECIPES));
        localStorage.setItem(SEEDED_KEY, "true");
        return structuredClone(SAMPLE_RECIPES);
      }
      localStorage.setItem(SEEDED_KEY, "true");
    }
    return recipes;
  } catch {
    throw new RecipeStorageError();
  }
}

export function getRecipe(id: string): Recipe | undefined {
  return getRecipes().find((r) => r.id === id);
}

export function saveRecipe(candidate: Recipe): void {
  const result = RecipeSchema.safeParse(candidate);
  if (!result.success) {
    const issue = result.error.issues[0];
    throw new Error(`Recipe could not be saved. ${issue.path.join(".")}: ${issue.message}`);
  }
  const recipe = result.data as Recipe;
  const recipes = getRecipes();
  const index = recipes.findIndex((r) => r.id === recipe.id);
  if (index >= 0) {
    recipes[index] = { ...recipe, updatedAt: new Date().toISOString() };
  } else {
    recipes.push({ ...recipe, bakeLog: recipe.bakeLog || [], notes: recipe.notes || "" });
  }
  localStorage.setItem(STORAGE_KEY, JSON.stringify(recipes));
  if (index >= 0) reconcileTimers(recipe.id, recipe);
}

export function saveRecipeCover(id: string, previous: RecipeCover | undefined, cover: RecipeCover | undefined) {
  const current = getRecipe(id);
  if (!current) throw new Error("This recipe was deleted. Your image couldn’t be saved.");
  if (JSON.stringify(current.cover) !== JSON.stringify(previous)) {
    throw new Error("The image changed in another tab. Close this window and reopen it to see the new image.");
  }
  saveRecipe({ ...current, cover });
}

export function deleteRecipe(id: string): void {
  const recipes = getRecipes();
  // Variants move up to the deleted recipe's parent. Variants of a deleted root stay grouped by its ID.
  const parentId = recipes.find((r) => r.id === id)?.parentId ?? id;
  const remaining = recipes.filter((r) => r.id !== id).map((r) => r.parentId === id ? { ...r, parentId } : r);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(remaining));
  reconcileTimers(id);
  try {
    localStorage.removeItem(planKey(id));
    sessionStorage.removeItem("bread-planner-draft:" + id);
    sessionStorage.removeItem("bread-planner-log-draft:" + id);
  } catch {
    // The saved recipe was already deleted.
  }
}

function saveCopy(recipe: Recipe, changes: Partial<Recipe>): Recipe {
  const now = new Date().toISOString();
  const copy: Recipe = {
    ...recipe,
    id: generateId(),
    bakeLog: [],
    ingredients: recipe.ingredients.map((ing) => ({ ...ing, id: generateId() })),
    steps: recipe.steps.map((s) => ({ ...s, id: generateId() })),
    createdAt: now,
    updatedAt: now,
    ...changes,
  };
  saveRecipe(copy);
  return copy;
}

/** Saves an independent copy without a link to the original. */
export function duplicateRecipe(id: string): Recipe | null {
  const recipe = getRecipe(id);
  return recipe ? saveCopy(recipe, { name: `${recipe.name} (Copy)`, parentId: undefined, forkNote: undefined }) : null;
}

/** Saves a linked copy to experiment with. `adjust` can change the dough before the first save. */
export function createVariant(id: string, name: string, forkNote: string, adjust = (recipe: Recipe) => recipe): Recipe | null {
  const recipe = getRecipe(id);
  return recipe ? saveCopy(adjust(recipe), { name, parentId: id, forkNote }) : null;
}

export function generateId(): string {
  return crypto.randomUUID();
}

export function exportRecipesJSON(): string {
  return JSON.stringify(getRecipes(), null, 2);
}

export function importRecipesFromJSON(json: string) {
  const incoming: unknown = JSON.parse(json);
  if (!Array.isArray(incoming)) throw new Error("Invalid format: expected an array");
  return addMissingRecipes(incoming);
}

function validBackup(recipe: Recipe) {
  const uniqueIds = (rows: { id: string }[]) => new Set(rows.map(row => row.id)).size === rows.length;
  return recipe.name.trim() && !["new", "import", ".", ".."].includes(recipe.id)
    && !/[/?#%\\\s]/.test(recipe.id)
    && uniqueIds(recipe.ingredients) && uniqueIds(recipe.steps) && uniqueIds(recipe.bakeLog)
    && recipe.bakeLog.every(entry => entry.photos?.every(photo => /^data:image\/(?:png|jpe?g|webp|gif);base64,/i.test(photo)) ?? true);
}

export function addMissingRecipes(incoming: unknown[], skipMatchingNames = false) {
  const existing = getRecipes();
  const positions = new Map(existing.map((recipe, index) => [recipe.id, index]));
  const restoredStarters: Recipe[] = [];
  const existingNames = new Set(existing.map((r) => r.name.trim().toLowerCase()));
  let added = 0;
  let skipped = 0;
  for (const record of incoming) {
    const result = RecipeSchema.safeParse(record);
    if (!result.success) {
      skipped++;
      continue;
    }
    const recipe = result.data as Recipe;
    if (!validBackup(recipe) || (skipMatchingNames && existingNames.has(recipe.name.trim().toLowerCase()))) {
      skipped++;
      continue;
    }
    const position = positions.get(recipe.id);
    recipe.tags = [...new Set(recipe.tags.map(tag => tag.trim()).filter(Boolean))];
    if (position === undefined) {
      positions.set(recipe.id, existing.length);
      existing.push(recipe);
    } else {
      // A fresh device already has the three built-in IDs. Never replace a baker's edits.
      const starter = !skipMatchingNames && SAMPLE_RECIPES.find(sample => sample.id === recipe.id);
      const current = starter && JSON.stringify(RecipeSchema.parse(existing[position]));
      if (!starter || JSON.stringify(RecipeSchema.parse(starter)) !== current || current === JSON.stringify(recipe)) {
        skipped++;
        continue;
      }
      existing[position] = recipe;
      restoredStarters.push(recipe);
    }
    existingNames.add(recipe.name.trim().toLowerCase());
    added++;
  }
  if (added) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(existing));
    for (const recipe of restoredStarters) reconcileTimers(recipe.id, recipe);
  }
  return { added, skipped };
}
