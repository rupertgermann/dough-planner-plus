import { describe, expect, it } from "vitest";
import { applySuggestion, compareRecipes, findPatterns, recipeFigures, suggestVariant } from "@/lib/experiment-analysis";
import { familyOrder, familyTree, nextVariantName, versionNumber } from "@/lib/lineage";
import type { Ingredient, Recipe } from "@/types/recipe";
import { bake, longer, root, wetter } from "./fixtures";

const ids = (tree: { recipe: Recipe }[]) => tree.map(({ recipe }) => recipe.id);

describe("recipe families", () => {
  const grandchild = { ...longer, id: "cold", name: "Cold Country Loaf", parentId: "wetter" };

  it("lists variants below their parent from any member and numbers them", () => {
    const tree = familyTree([longer, grandchild, root, wetter], "cold");
    expect(tree.map(({ recipe, depth }) => [recipe.id, depth])).toEqual([["root", 0], ["longer", 1], ["wetter", 1], ["cold", 2]]);
    expect(tree.map(versionNumber)).toEqual([1, 3, 2, 3]);
    expect(nextVariantName(wetter, [root, wetter, longer])).toBe("Country Loaf (v4)");
    expect(nextVariantName(root, [root])).toBe("Country Loaf (v2)");
  });

  it("keeps siblings together after their root is gone and survives circular links", () => {
    expect(ids(familyTree([wetter, longer], "longer"))).toEqual(["wetter", "longer"]);
    const loop = [{ ...root, parentId: "wetter" }, wetter];
    expect(ids(familyTree(loop, "root")).sort()).toEqual(["root", "wetter"]);
    expect(familyOrder(loop).size).toBe(2);
  });

  it("orders the library by family", () => {
    const apple = { ...root, id: "apple", name: "Apple Bread" };
    const zopf = { ...root, id: "zopf", name: "Zopf" };
    expect([...familyOrder([zopf, grandchild, longer, wetter, root, apple]).keys()]).toEqual(["apple", "root", "longer", "wetter", "cold", "zopf"]);
  });
});

describe("comparison", () => {
  it("compares weights across units and matches repeated step names in order", () => {
    const fold = { id: "a", name: "Fold", durationMinutes: 5, instructions: "" };
    const before = { ...root, steps: [fold, { ...fold, id: "b" }] };
    const after = {
      ...wetter, steps: [fold, { ...fold, id: "b", durationMinutes: 10 }, { ...fold, id: "c", name: "Rest" }],
      ingredients: [...wetter.ingredients.filter(item => item.id !== "salt"), { id: "rye", name: "Rye flour", amount: "125", unit: "g" }],
    };
    expect(recipeFigures(wetter)).toEqual({ hydration: 76, prefermentPct: 20, wholeGrainPct: 0, bulkMinutes: 240, proofMinutes: 90 });
    const result = compareRecipes(before, after);
    expect(result.steps.map(pair => [pair.before?.durationMinutes, pair.after?.durationMinutes])).toEqual([[5, 5], [5, 10], [undefined, 5]]);
    expect(result.summary).toBe("Less hydration · Less preferment · More whole grain · Removed Salt");
    expect(compareRecipes(root, root).summary).toBe("");
  });

  it("leaves out figures the recipe doesn't state", () => {
    const vague = { ingredients: [...root.ingredients, { id: "x", name: "Rye flour", amount: "some", unit: "" }], steps: [] };
    expect(recipeFigures(vague)).toEqual({ hydration: null, prefermentPct: null, wholeGrainPct: null, bulkMinutes: null, proofMinutes: null });
  });
});

describe("insights", () => {
  it("needs three rated versions and ignores figures that never changed", () => {
    expect(findPatterns([root, wetter])).toEqual([]);
    expect(findPatterns([root, wetter, { ...longer, bakeLog: [] }])).toEqual([]);
    expect(findPatterns([root, wetter, longer])).toEqual([{ figure: "hydration", r: expect.closeTo(0.79, 2), versions: 3 }]);
    expect(findPatterns([root, wetter, longer].map(recipe => ({ ...recipe, bakeLog: [bake(4)] })))).toEqual([]);
  });

  it("suggests the change that helped before and applies it in the recipe's own unit", () => {
    const family = [root, wetter, longer];
    expect(suggestVariant(longer, family)).toMatchObject({ figure: "hydration", current: 70, target: 76, note: "Increase hydration from 70% to 76%" });
    // The wetter variant is already the root with 76% hydration.
    expect(suggestVariant(root, family)).toBeNull();
    const next = applySuggestion(wetter, suggestVariant(wetter, family)!);
    expect(next.ingredients[1]).toMatchObject({ amount: "0.41", unit: "kg" });
    expect(recipeFigures(next).hydration).toBe(82);
    expect(wetter.ingredients[1].amount).toBe("0.38");
  });

  it("keeps the flour weight when changing whole grain and never goes below zero", () => {
    const more = applySuggestion(root, { figure: "wholeGrainPct", current: 0, target: 10 });
    expect(more.ingredients.map(item => [item.name, item.amount])).toEqual([["Bread flour", "450"], ["Water", "350"],
      ["Sourdough starter", "100"], ["Salt", "10"], ["Whole wheat flour", "50"]]);
    const less = applySuggestion(more, { figure: "wholeGrainPct", current: 10, target: 0 });
    expect(recipeFigures(less)).toMatchObject({ wholeGrainPct: 0, hydration: 70 });
    const starter = applySuggestion({ ...root, ingredients: root.ingredients.map((item): Ingredient => ({ ...item, percentage: "20" })) },
      { figure: "prefermentPct", current: 20, target: 15 }).ingredients[2];
    expect(starter).toMatchObject({ amount: "75", percentage: undefined });
    const steps = applySuggestion(root, { figure: "bulkMinutes", current: 240, target: 210 }).steps;
    expect(steps.map(step => step.durationMinutes)).toEqual([210, 90]);
  });
});
