import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, expect, it, vi } from "vitest";
import { TooltipProvider } from "@/components/ui/tooltip";
import { getRecipes, saveRecipeCover } from "@/lib/storage";
import RecipeDetail from "@/pages/RecipeDetail";
import RecipeEditor from "@/pages/RecipeEditor";
import { toast } from "sonner";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem("bread-planner-seeded", "true");
  vi.clearAllMocks();
});

function openEditor(id = "new") {
  return render(<TooltipProvider><MemoryRouter initialEntries={[`/recipe/${id}`]}>
    <Routes>
      <Route path="/" element={<h1>Recipe library</h1>} />
      <Route path="/recipe/:id" element={<RecipeEditor />} />
      <Route path="/view/:id" element={<RecipeDetail />} />
    </Routes>
  </MemoryRouter></TooltipProvider>);
}

function fillIngredient(index: number, name: string, amount: string, unit: string, percentage: string) {
  for (const [label, value] of [["Ingredient name", name], ["Amount", amount], ["Unit", unit], ["%", percentage]]) {
    fireEvent.change(screen.getAllByPlaceholderText(label)[index], { target: { value } });
  }
}

function stepAction(position: number, name: string) {
  fireEvent.keyDown(screen.getByLabelText(`Step ${position} actions`), { key: "Enter" });
  fireEvent.click(within(screen.getByRole("menu")).getByRole("menuitem", { name }));
}

function fillStep(index: number, name: string, minutes: string, instructions: string) {
  for (const [label, value] of [["Step name", name], ["0", minutes], ["Instructions", instructions]]) {
    fireEvent.change(screen.getAllByPlaceholderText(label)[index], { target: { value } });
  }
}

it("creates a recipe with the intended tags, ingredients, and ordered steps", () => {
  openEditor();
  expect(screen.getByRole("heading", { name: "New recipe" })).toBeVisible();
  const name = screen.getByRole("textbox", { name: "Recipe name" });
  fireEvent.change(name, { target: { value: "  Weekend rye  " } });
  fireEvent.change(screen.getByRole("textbox", { name: "Description" }), { target: { value: "  A seeded loaf  " } });
  fireEvent.change(screen.getByRole("textbox", { name: "Notes" }), { target: { value: "  Mix gently.  " } });

  fireEvent.click(screen.getByText("Rye", { exact: true }));
  fireEvent.click(screen.getByText("Sweet", { exact: true }));
  fireEvent.click(screen.getByText("Sweet", { exact: true }));
  const tag = screen.getByPlaceholderText("Add custom tag…");
  for (const value of ["  Test bake  ", "Weekday", "Weekday", "   "]) {
    fireEvent.change(tag, { target: { value } });
    fireEvent.keyDown(tag, { key: "Enter" });
  }
  fireEvent.click(screen.getByText("Test bake ×"));

  const ingredients = within(screen.getByRole("region", { name: "Ingredients" }));
  fillIngredient(0, "Rye flour", "500", "g", "100");
  fireEvent.click(ingredients.getByRole("button", { name: "Add ingredient" }));
  fillIngredient(1, "Salt", "10", "g", "2");
  fireEvent.click(ingredients.getByRole("button", { name: "Add ingredient" }));
  fillIngredient(2, "Water", "365", "g", "73");
  fireEvent.click(screen.getByRole("button", { name: "Remove ingredient Salt" }));
  fireEvent.click(ingredients.getByRole("button", { name: "Add ingredient" }));

  const steps = within(screen.getByRole("region", { name: "Baking steps" }));
  const addStep = steps.getByRole("button", { name: "Add step" });
  fillStep(0, "Mix", "12", "Mix gently.");
  fireEvent.click(addStep);
  fillStep(1, "Cooling", "50", "Cool on a rack.");
  fireEvent.click(addStep);

  fireEvent.keyDown(window, { key: "s" });
  expect(getRecipes()).toEqual([]);
  fireEvent.keyDown(window, { key: "S", metaKey: true });

  expect(screen.getByRole("heading", { name: "Weekend rye" })).toBeVisible();
  const recipes = getRecipes();
  expect(recipes).toHaveLength(1);
  expect(recipes[0]).toMatchObject({
    name: "Weekend rye", description: "A seeded loaf", notes: "Mix gently.", tags: ["Rye", "Weekday"], bakeLog: [],
    ingredients: [
      { name: "Rye flour", amount: "500", unit: "g", percentage: "100" },
      { name: "Water", amount: "365", unit: "g", percentage: "73" },
    ],
    steps: [
      { name: "Mix", durationMinutes: 12, instructions: "Mix gently." },
      { name: "Cooling", durationMinutes: 50, instructions: "Cool on a rack." },
    ],
  });
});

it("inserts steps around an existing step and keeps instructions and times with the right row", () => {
  const bake = { id: "oven", name: "Bake", durationMinutes: 40, instructions: "Bake until golden." };
  localStorage.setItem("bread-planner-recipes", JSON.stringify([{
    id: "loaf", name: "Tin loaf", description: "", notes: "", tags: [], ingredients: [], steps: [bake],
    createdAt: "2026-03-19", updatedAt: "2026-03-19",
  }]));
  openEditor("loaf");
  stepAction(1, "Insert above");
  fillStep(0, "Mix", "12", "Mix gently.");
  stepAction(2, "Insert below");
  fillStep(2, "Cool", "50", "Cool on a rack.");
  stepAction(2, "Remove step");
  stepAction(2, "Move up");
  fireEvent.keyDown(window, { key: "s", ctrlKey: true });
  expect(getRecipes()[0].steps).toMatchObject([
    { name: "Cool", durationMinutes: 50, instructions: "Cool on a rack." },
    { name: "Mix", durationMinutes: 12, instructions: "Mix gently." },
  ]);
});

it("recovers partial rows and a pending tag without saving or discarding incomplete work", () => {
  const first = openEditor();
  const name = screen.getByLabelText("Recipe name");
  fireEvent.change(name, { target: { value: "   " } });
  fireEvent.keyDown(window, { key: "s", ctrlKey: true });
  expect(screen.getByRole("alert")).toHaveTextContent("Please enter a recipe name");
  expect(name).toHaveFocus();
  expect(getRecipes()).toEqual([]);
  fireEvent.change(name, { target: { value: "Sunday rye" } });
  fireEvent.change(screen.getByLabelText("Custom tag"), { target: { value: "Family" } });
  fillIngredient(0, "", "1", "kg", "");
  fillStep(0, "Rest", "-20", "Cover well.");
  first.unmount();

  openEditor();
  expect(screen.getByLabelText("Custom tag")).toHaveValue("Family");
  fireEvent.click(screen.getByRole("button", { name: "Save recipe" }));
  expect(screen.getByLabelText("Ingredient 1 name")).toHaveFocus();
  expect(screen.getByRole("alert")).toHaveTextContent("ingredient 1");
  fireEvent.change(screen.getByLabelText("Ingredient 1 name"), { target: { value: "Rye flour" } });
  fireEvent.click(screen.getByRole("button", { name: "Save recipe" }));
  expect(screen.getByLabelText("Step 1 duration in minutes")).toHaveFocus();
  expect(getRecipes()).toEqual([]);
  fireEvent.change(screen.getByLabelText("Step 1 duration in minutes"), { target: { value: "20" } });
  fireEvent.click(screen.getByRole("button", { name: "Save recipe" }));
  expect(getRecipes()[0]).toMatchObject({
    name: "Sunday rye", tags: ["Family"], ingredients: [{ amount: "1", unit: "kg" }],
    steps: [{ name: "Rest", durationMinutes: 20, instructions: "Cover well." }],
  });
  expect(sessionStorage.getItem("bread-planner-draft:new")).toBeNull();
});

it("clears a restored draft when edits to a recipe with a custom image are undone", () => {
  localStorage.clear();
  saveRecipeCover("demo-brioche", undefined, { kind: "illustration", id: "rolls" });
  const view = openEditor("demo-brioche");
  fireEvent.change(screen.getByLabelText("Recipe name"), { target: { value: "Milk rolls" } });
  view.unmount();
  openEditor("demo-brioche");
  expect(screen.getByLabelText("Recipe name")).toHaveValue("Milk rolls");
  fireEvent.change(screen.getByLabelText("Recipe name"), { target: { value: "French Brioche" } });
  expect(sessionStorage.getItem("bread-planner-draft:demo-brioche")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
  expect(screen.getByRole("heading", { name: "French Brioche" })).toBeVisible();
});

it("clears the draft after undoing a flour edit even when percentages were calculated on screen", () => {
  localStorage.clear();
  openEditor("demo-sourdough");
  const amount = screen.getByLabelText("Ingredient 1 amount");
  const water = screen.getByLabelText("Ingredient 2 baker’s percentage");
  fireEvent.change(amount, { target: { value: "600" } });
  expect(water).toHaveValue("62.5");
  fireEvent.change(amount, { target: { value: "500" } });
  expect(water).toHaveValue("75.0");
  expect(sessionStorage.getItem("bread-planner-draft:demo-sourdough")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
  expect(screen.getByRole("heading", { name: "Classic Sourdough" })).toBeVisible();
});

it("validates the flour weight and recalculates percentages only for positive amounts", () => {
  openEditor();
  const calculate = screen.getByRole("button", { name: "Calc %" });
  fillIngredient(0, "Water", "100", "g", "45");
  fireEvent.click(calculate);
  expect(toast.error).toHaveBeenLastCalledWith("Add an ingredient with flour in the name to calculate percentages.");
  expect(screen.getByPlaceholderText("%")).toHaveValue("45");

  const ingredients = within(screen.getByRole("region", { name: "Ingredients" }));
  for (const [index, name, amount] of [
    [1, "Harina integral", "0"], [2, "Farine", ""], [3, "Salt", "0"],
  ] as const) {
    fireEvent.click(ingredients.getByRole("button", { name: "Add ingredient" }));
    fillIngredient(index, name, amount, "g", "88");
  }
  fireEvent.click(calculate);
  expect(toast.error).toHaveBeenLastCalledWith("Use a weight like grams or kilograms for each flour.");
  fillIngredient(2, "Farine", "0", "g", "88");
  fireEvent.click(calculate);
  expect(toast.error).toHaveBeenLastCalledWith("Flour weight must be greater than 0");
  expect(screen.getAllByPlaceholderText("%").map((field) => field.getAttribute("value")))
    .toEqual(["45", "88", "88", "88"]);

  fillIngredient(1, "Harina integral", "200", "g", "88");
  fireEvent.click(calculate);
  expect(toast.success).toHaveBeenCalledWith("Calculated percentages based on 200 g total flour");
  expect(screen.getAllByPlaceholderText("%").map((field) => field.getAttribute("value")))
    .toEqual(["50.0", "100.0", "", ""]);
});

it("lets a saved recipe with no ingredients or steps be edited and redirects missing recipes", () => {
  const saved = {
    id: "draft", name: "Unfinished loaf", description: "Waiting on the dough", notes: "", tags: [],
    ingredients: [], steps: [], bakeLog: [], createdAt: "2026-11-01", updatedAt: "2026-11-01",
  };
  localStorage.setItem("bread-planner-recipes", JSON.stringify([saved]));
  const editor = openEditor(saved.id);
  expect(screen.getByRole("textbox", { name: "Recipe name" })).toHaveValue(saved.name);
  expect(screen.getByPlaceholderText("Ingredient name")).toHaveValue("");
  expect(screen.getByPlaceholderText("Step name")).toHaveValue("");
  expect(screen.getByPlaceholderText("0")).toHaveDisplayValue("");
  fillIngredient(0, "Wheat flour", "350", "g", "");
  fillStep(0, "Mix", "", "Combine with water");
  fireEvent.click(screen.getByRole("button", { name: "Save recipe" }));
  expect(toast.success).toHaveBeenCalledWith("Recipe updated.");
  expect(getRecipes()).toEqual([expect.objectContaining({
    id: saved.id,
    createdAt: saved.createdAt,
    ingredients: [expect.objectContaining({ name: "Wheat flour", amount: "350" })],
    steps: [expect.objectContaining({ name: "Mix", durationMinutes: 0 })],
  })]);
  editor.unmount();

  openEditor("missing");
  expect(screen.getByRole("heading", { name: "Recipe library" })).toBeVisible();
  expect(getRecipes()).toHaveLength(1);
});

it.each([
  [new Error("Storage full"), "Storage full"],
  [new DOMException("Storage full", "QuotaExceededError"), "Storage is full. Free up some space and try saving again."],
])("keeps a draft open when storage refuses the write (%s)", (error, message) => {
  openEditor();
  const name = screen.getByRole("textbox", { name: "Recipe name" });
  fireEvent.change(name, { target: { value: "Unwritten loaf" } });
  const write = vi.spyOn(Storage.prototype, "setItem").mockImplementationOnce(() => {
    throw error;
  });
  try {
    fireEvent.click(screen.getByRole("button", { name: "Save recipe" }));
    expect(toast.error).toHaveBeenCalledWith(message);
    expect(name).toHaveValue("Unwritten loaf");
    expect(getRecipes()).toEqual([]);
  } finally {
    write.mockRestore();
  }
});
