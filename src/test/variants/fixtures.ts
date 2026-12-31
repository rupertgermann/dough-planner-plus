import type { BakeLogEntry, Recipe } from "@/types/recipe";

export const bake = (rating: number, changes: Partial<BakeLogEntry> = {}): BakeLogEntry =>
  ({ id: `bake-${rating}`, date: "2026-03-12T09:00:00.000Z", rating, notes: "Baked", changes: "", ...changes });

export const root: Recipe = {
  id: "root", name: "Country Loaf", description: "Base dough", notes: "", tags: ["Sourdough"],
  ingredients: [
    { id: "flour", name: "Bread flour", amount: "500", unit: "g" },
    { id: "water", name: "Water", amount: "350", unit: "g" },
    { id: "starter", name: "Sourdough starter", amount: "100", unit: "g" },
    { id: "salt", name: "Salt", amount: "10", unit: "g" },
  ],
  steps: [
    { id: "bulk", name: "Bulk fermentation", durationMinutes: 240, instructions: "Stretch and fold." },
    { id: "proof", name: "Final proof", durationMinutes: 90, instructions: "Proof until airy." },
  ],
  bakeLog: [bake(2.5, { crumbRating: 2, ovenSpring: 2 })],
  createdAt: "2026-03-10T10:00:00.000Z", updatedAt: "2026-03-10T10:00:00.000Z",
};

// 0.38 kg keeps the family honest about units.
export const wetter: Recipe = {
  ...root, id: "wetter", name: "Country Loaf (v2)", parentId: "root", forkNote: "Open up the crumb",
  ingredients: root.ingredients.map(item => item.id === "water" ? { ...item, amount: "0.38", unit: "kg" } : item),
  bakeLog: [bake(4.6)],
};

export const longer: Recipe = {
  ...root, id: "longer", name: "Country Loaf (v3)", parentId: "root", forkNote: "Longer bulk",
  steps: root.steps.map(step => step.id === "bulk" ? { ...step, durationMinutes: 300 } : step),
  bakeLog: [bake(3.8)],
};
