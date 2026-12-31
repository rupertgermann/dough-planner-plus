import { describe, expect, it } from "vitest";
import { quickParseRecipeText } from "@/lib/import/quick-parse";

describe("quickParseRecipeText", () => {

  it.each([
    ["1½", "355"],
    ["1 ½", "355"],
    ["1 1/2", "355"],
    ["½", "118"],
    ["1/2", "118"],
  ])("preserves %s cups through metric normalization", (amount, metric) => {
    const result = quickParseRecipeText(`Test Loaf
Ingredients
${amount} cups water
Instructions
Mix water.`);
    expect(result.ingredients[0]).toEqual({ name: "water", amount: metric, unit: `ml (${amount} cups)` });
  });

  it("keeps numbered step text, units, notes and fractional times when pasted from Markdown", () => {
    const result = quickParseRecipeText([
      "# Sunday rolls", "## Ingredients", "- 1,5 kg bread flour", "2 ripe bananas", "1/16 tsp yeast",
      "**Method:**", "Step 1: Mix for 1½ hours", "Step 2 – Rest for 1 hour and 20 minutes", "3.Bake 1.5 hours",
      "Notes:", "Leave space for rising.",
    ].join("\n"));
    expect(result.name).toBe("Sunday rolls");
    expect(result.ingredients).toEqual([
      { name: "bread flour", amount: "1,5", unit: "kg" },
      { name: "ripe bananas", amount: "2", unit: "" },
      { name: "yeast", amount: "0.308", unit: "ml (1/16 tsp)" },
    ]);
    expect(result.steps.map(step => [step.name, step.durationMinutes])).toEqual([
      ["Mix for 1½ hours", 90], ["Rest for 1 hour and 20 minutes", 80], ["Bake 1.5 hours", 90],
    ]);
    expect(result.notes).toBe("Leave space for rising.");
  });

  it("keeps ranges separate and reads short clock notation and long cold ferments", () => {
    const draft = quickParseRecipeText([
      "Slow loaf", "1,000 g bread flour", ".5 l water", "⅜ tsp yeast", "1–2 tbsp seeds", "¼ to ½ cup of walnuts",
      "1. Mix for 8min", "2. Rest 1h30m", "3. Refrigerate for 1 day and 2 hours",
    ].join("\n"));
    expect(draft.ingredients).toEqual([
      { name: "bread flour", amount: "1,000", unit: "g" },
      { name: "water", amount: ".5", unit: "l" },
      { name: "yeast", amount: "1.85", unit: "ml (⅜ tsp)" },
      { name: "seeds", amount: "1–2", unit: "tbsp" },
      { name: "walnuts", amount: "¼ to ½", unit: "cup" },
    ]);
    expect(draft.steps.map(step => step.durationMinutes)).toEqual([8, 90, 1560]);
  });

  it("separates numbered ingredients from directions and fold intervals from total fermentation time", () => {
    const draft = quickParseRecipeText([
      "Weekend tin loaf", "Ingredients", "1. Bread flour: 500g", "2. Sea salt 10 g", "3. Water – 350 ml", "4. ½ tsp yeast",
      "Directions", "1. Fold every 30 minutes for 3 hours", "2. Refrigerate for 12–18 hours", "3. Bake for 35 minutes",
    ].join("\n"));
    expect(draft.ingredients).toEqual([
      { name: "Bread flour", amount: "500", unit: "g" },
      { name: "Sea salt", amount: "10", unit: "g" },
      { name: "Water", amount: "350", unit: "ml" },
      { name: "yeast", amount: "2.46", unit: "ml (½ tsp)" },
    ]);
    expect(draft.steps.map(step => step.durationMinutes)).toEqual([180, 720, 35]);
    expect(draft.steps[1].instructions).toContain("12–18 hours");
    expect(draft.warnings).toEqual(["Step 2 gives a time range. The timer uses the shorter time."]);
  });

  it("recognizes numbered measurements without headings and leaves an interval-only step untimed", () => {
    const draft = quickParseRecipeText("Country loaf\n1. 500 g flour\n2. 325 g water\n1. Mix well\n2. Fold every 30 minutes until doubled");
    expect(draft.ingredients.map(item => item.name)).toEqual(["flour", "water"]);
    expect(draft.steps.map(step => step.durationMinutes)).toEqual([0, 0]);
    expect(draft.warnings).toEqual(["Step 2 only gives a repeat interval. Add the total time if you know it."]);
  });

  it("combines a single duration but flags instructions with several separate times", () => {
    const draft = quickParseRecipeText([
      "Dutch oven bread", "500 g flour", "370 ml water", "1. Rest for 1 hour, 15 minutes.",
      "2. Bake covered for 20 minutes, then uncovered for 25 minutes.",
      "3. Bake for 30 minutes, 20 minutes for smaller rolls.",
      "4. Refrigerate for 12 hours, 24 hours for a tangier loaf.",
      "5. Fold every 30 minutes, 3 hours total.",
    ].join("\n"));
    expect(draft.steps.map(step => step.durationMinutes)).toEqual([75, 20, 30, 720, 180]);
    expect(draft.steps[1].instructions).toContain("25 minutes");
    expect(draft.warnings).toEqual([2, 3, 4].map(step => `Step ${step} lists several times. The timer uses the first one.`));
  });

  it("extracts ingredients and steps from structured pasted text", () => {
    const result = quickParseRecipeText(`
      Weekend Sourdough

      Ingredients
      500 g bread flour
      350 g water
      10 g salt

      Instructions
      1. Mix all ingredients - 10 min
      2. Bulk ferment - 2 hours
      3. Bake - 35 min
    `);

    expect(result.name).toBe("Weekend Sourdough");
    expect(result.ingredients).toHaveLength(3);
    expect(result.ingredients[0]).toEqual({
      name: "bread flour",
      amount: "500",
      unit: "g",
    });
    expect(result.steps).toHaveLength(3);
    expect(result.steps[1].durationMinutes).toBe(120);
  });

  it("throws when no usable ingredients or steps can be found", () => {
    expect(() => quickParseRecipeText("Just a loose baking note with no structure.")).toThrow();
  });

  it.each(["Method", "Directions", "Steps", "Instruction"])(
    "finds ingredients and numbered steps with the %s heading",
    (heading) => {
      const result = quickParseRecipeText([
        "Country loaf", "WHAT YOU NEED", "* 500 g of flour", "• ¼ cup water", "- oil to taste", "2 eggs",
        heading, "1) Knead - 12 mins", "2. Proof - 2 hrs", "3) Bake - 30 minutes", "4) Cool",
      ].join("\r\n"));
      expect(result).toEqual({
        name: "Country loaf", description: "", notes: "", tags: [], warnings: [],
        ingredients: [
          { name: "flour", amount: "500", unit: "g" },
          { name: "water", amount: "59", unit: "ml (¼ cup)" },
          { name: "oil to taste", amount: "", unit: "" },
          { name: "eggs", amount: "2", unit: "" },
        ],
        steps: [
          { name: "Knead - 12 mins", instructions: "Knead - 12 mins", durationMinutes: 12 },
          { name: "Proof - 2 hrs", instructions: "Proof - 2 hrs", durationMinutes: 120 },
          { name: "Bake - 30 minutes", instructions: "Bake - 30 minutes", durationMinutes: 30 },
          { name: "Cool", instructions: "Cool", durationMinutes: 0 },
        ],
      });
    },
  );

  it("uses a default name when pasted ingredients and timed steps have no headings", () => {
    const result = quickParseRecipeText([
      "rye", "* 350 g flour", "• 210 g water", "- 8 g salt", "1) Fold for 11 min",
      "2. Proof for 1 hour", "3) Bake for 2 h",
    ].join("\n"));
    expect(result.name).toBe("Imported Recipe");
    expect(result.ingredients.map(({ name }) => name)).toEqual(["flour", "water", "salt"]);
    expect(result.steps.map(({ durationMinutes }) => durationMinutes)).toEqual([11, 60, 120]);
  });

  it("keeps ingredient names and step numbering separate in a longer recipe", () => {
    const longInstruction = "Shape each dough piece gently and place it on a floured board for 45 min.";
    const result = quickParseRecipeText([
      "Multigrain Tin",
      "Ingredient",
      "12  11/16 cups OF   flour",
      "13/16 cup cream of tartar",
      "10½ cups water",
      "Step",
      "10)  Mix for 25mins at speed 2.",
      `11.${longInstruction}`,
    ].join("\n"));
    expect(result.ingredients).toEqual([
      { name: "flour", amount: "3002", unit: "ml (12 11/16 cups)" },
      { name: "cream of tartar", amount: "192", unit: "ml (13/16 cup)" },
      { name: "water", amount: "2484", unit: "ml (10½ cups)" },
    ]);
    expect(result.steps).toEqual([
      { name: "Mix for 25mins at speed 2.", instructions: "Mix for 25mins at speed 2.", durationMinutes: 25 },
      { name: "Shape each dough piece gently", instructions: longInstruction, durationMinutes: 45 },
    ]);
  });

  it.each(["Ingredients\n500 g flour", "Instructions\nMix for 10 min"])(
    "rejects a draft missing either ingredients or instructions (%s)",
    (source) => expect(() => quickParseRecipeText(source)).toThrow(),
  );
});
