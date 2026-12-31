import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, expect, it, vi } from "vitest";
import { toast } from "sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { getRecipes } from "@/lib/storage";
import RecipeDetail from "@/pages/RecipeDetail";
import RecipeEditor from "@/pages/RecipeEditor";
import type { Recipe } from "@/types/recipe";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const original = {
  id: "rye", name: "Kitchen rye", description: "A seeded loaf", notes: "A **warm** proof.", tags: ["Rye"],
  ingredients: [{ id: "flour", name: "Rye flour", amount: "500", unit: "g" }],
  steps: [{ id: "mix", name: "Mix", durationMinutes: 60, instructions: "Mix the dough" }],
  bakeLog: [{ id: "bake-1", date: "2026-11-03", rating: 4, notes: "Good rise", changes: "" }],
  createdAt: "2026-11-01", updatedAt: "2026-11-02",
} satisfies Recipe;
const oat = { ...original, id: "oat", name: "Oat tin", bakeLog: [] };

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  localStorage.setItem("bread-planner-seeded", "true");
  localStorage.setItem("bread-planner-recipes", JSON.stringify([original, oat]));
});

it("shows total duration and scales quantities while preserving baker's percentages", () => {
  localStorage.setItem("bread-planner-recipes", JSON.stringify([{
    ...original,
    ingredients: [
      ...original.ingredients,
      { id: "second", name: "FARINE de blé", amount: "250", unit: "g" },
      { id: "water", name: "Water", amount: "525", unit: "g" },
      { id: "spice", name: "Caraway", amount: "to taste", unit: "" },
      { id: "salt", name: "Salt", amount: "0", unit: "g" },
      { id: "seeds", name: "Seeds", amount: "", unit: "g" },
    ],
    steps: [
      ...original.steps,
      { id: "bulk", name: "Ferment", durationMinutes: 75, instructions: "Cover and rest" },
      { id: "shape", name: "Shape", durationMinutes: 8, instructions: "" },
    ],
  }]));
  openDetail(original.id);

  for (const label of ["A seeded loaf", "2h 23m", "6 ingredients", "3 steps",
    "1h", "1h 15m", "8 min", "Cover and rest", "Baker’s %"]) {
    expect(screen.getByText(label)).toBeVisible();
  }
  fireEvent.click(screen.getByRole("button", { name: "1.5×" }));
  expect(screen.getByText("Scaled: 1.5×")).toBeInTheDocument();
  for (const [name, amount, percentage] of [
    ["Rye flour", "750 g", "66.7%"],
    ["FARINE de blé", "375 g", "33.3%"],
    ["Water", "787.5 g", "70.0%"],
    ["Caraway", "to taste", null],
    ["Salt", "0 g", null],
    ["Seeds", "g", null],
  ] as const) {
    const row = within(screen.getByText(name, { selector: "li > span" }).closest("li")!);
    expect(row.getByText(amount)).toBeVisible();
    if (percentage) expect(row.getByText(percentage)).toBeVisible();
    else expect(row.queryByText(/%$/)).toBeNull();
  }

  fireEvent.click(screen.getByRole("button", { name: "1×" }));
  expect(screen.getByText("525 g", { selector: "li > span" })).toBeVisible();
  expect(screen.queryByText(/Scaled:/)).toBeNull();
});

it("uses compatible weights for hydration and scales fractions without scaling free text or keeping obsolete references", () => {
  localStorage.setItem("bread-planner-recipes", JSON.stringify([{
    ...original,
    ingredients: [
      { id: "flour", name: "Rye flour", amount: "1", unit: "kg" },
      { id: "water", name: "Water", amount: "650", unit: "ml (2¾ cups)" },
      { id: "eggs", name: "Eggs", amount: "2", unit: "large" },
      { id: "spice", name: "Caraway", amount: "1 ½", unit: "tsp" },
      { id: "butter", name: "Butter", amount: "1–2", unit: "tbsp" },
    ],
  }]));
  openDetail(original.id);
  expect(screen.getByRole("button", { name: "65.0% hydration" })).toBeVisible();
  expect(screen.getByText("650 ml (2¾ cups)")).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "1.5×" }));
  const items = within(screen.getByRole("list", { name: "Ingredients" }));
  for (const label of ["1.5 kg", "975 ml", "3 large", "2.25 tsp", "1–2 tbsp", "65.0%"]) {
    expect(items.getByText(label)).toBeVisible();
  }
  expect(items.getAllByText(/%$/)).toHaveLength(2);
  expect(items.getByText("Unscaled").closest("li")).toHaveTextContent("1–2 tbsp");
});

it("doesn’t estimate hydration from partial measurements or count starter flour twice", () => {
  const measured = [
    ...original.ingredients,
    { id: "water", name: "Water", amount: "350", unit: "g" },
    { id: "starter", name: "Rye flour starter", amount: "100", unit: "g" },
    { id: "milk", name: "Milk powder", amount: "25", unit: "g" },
  ];
  localStorage.setItem("bread-planner-recipes", JSON.stringify([{ ...original, ingredients: measured }]));
  const first = openDetail(original.id);
  expect(screen.getByRole("button", { name: "70.0% hydration" })).toBeVisible();
  first.unmount();
  const incomplete = [...measured, { id: "wheat", name: "Wheat flour", amount: "", unit: "g" }];
  localStorage.setItem("bread-planner-recipes", JSON.stringify([{ ...original, ingredients: incomplete }]));
  openDetail(original.id);
  expect(screen.queryByRole("button", { name: /hydration/ })).toBeNull();
  expect(screen.queryByText("Baker’s %")).toBeNull();
  expect(screen.getByText(/weight for each flour/)).toBeVisible();
});

it("omits empty recipe sections and redirects a missing recipe to the library", () => {
  localStorage.setItem("bread-planner-recipes", JSON.stringify([{
    ...original, description: "", notes: "", ingredients: [], steps: [],
  }]));
  const detail = openDetail(original.id);
  for (const label of ["Untimed", "0 ingredients", "0 steps"]) {
    expect(screen.getByText(label)).toBeVisible();
  }
  expect(screen.queryByText(/Start at|Bread ready!|baker's %/)).toBeNull();
  expect(screen.queryByText("Notes", { exact: true })).toBeNull();
  detail.unmount();
  expect(document.title).toBe("Dough Planner Plus");

  openDetail("missing");
  expect(screen.getByRole("heading", { name: "Recipe library" })).toBeVisible();
});

it.each(["Duplicate", "Delete"])("keeps the recipe open when %s cannot write to storage", (action) => {
  openDetail(original.id);
  const write = vi.spyOn(Storage.prototype, "setItem").mockImplementationOnce(() => {
    throw new Error("Storage is read-only");
  });
  try {
    selectAction(original.name, action);
    if (action === "Delete") {
      fireEvent.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Delete" }));
    }
    expect(toast.error).toHaveBeenCalledWith(expect.stringMatching(/storage/i));
    expect(toast.success).not.toHaveBeenCalled();
    expect(screen.getByRole("heading", { name: original.name })).toBeVisible();
    expect(getRecipes()).toEqual([original, oat]);
  } finally {
    write.mockRestore();
  }
});

function selectAction(recipe: string, name: string) {
  fireEvent.keyDown(screen.getByRole("button", { name: `Actions for ${recipe}` }), { key: "Enter" });
  fireEvent.click(screen.getByRole("menuitem", { name }));
}

function openDetail(id: string) {
  return render(<TooltipProvider><MemoryRouter initialEntries={[`/view/${id}`]}>
    <Routes>
      <Route path="/" element={<h1>Recipe library</h1>} />
      <Route path="/view/:id" element={<RecipeDetail />} />
      <Route path="/recipe/:id" element={<RecipeEditor />} />
    </Routes>
  </MemoryRouter></TooltipProvider>);
}

it("previews illustrations without saving on cancel and can restore the automatic image", () => {
  openDetail(original.id);
  const click = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
  click("Change image");
  click("Bagels");
  click("Cancel");
  expect(getRecipes()[0]).toEqual(original);
  click("Change image");
  click("Baguette");
  click("Save image");
  expect(getRecipes()[0]).toMatchObject({ cover: { kind: "illustration", id: "baguette" }, bakeLog: original.bakeLog });
  click("Change image");
  expect(screen.getByRole("button", { name: "Baguette" })).toHaveAttribute("aria-pressed", "true");
  click("Restore default");
  expect(screen.getByText("Automatic · Rye loaf")).toBeVisible();
  click("Save image");
  expect(getRecipes()[0].cover).toBeUndefined();
});

it("only submits the name, ingredient names and style after explicit confirmation", async () => {
  const fetchImage = vi.fn()
    .mockResolvedValueOnce(Response.json({ available: true }))
    .mockResolvedValueOnce(Response.json({ error: "Generation is disabled." }, { status: 503 }));
  vi.stubGlobal("fetch", fetchImage);
  try {
    openDetail(original.id);
    fireEvent.click(screen.getByRole("button", { name: "Change image" }));
    expect(fetchImage).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Generate with AI" }));
    fireEvent.click(await screen.findByRole("radio", { name: /Photograph/ }));
    expect(fetchImage).toHaveBeenCalledOnce();
    expect(fetchImage.mock.calls[0][1].body).toBeUndefined();
    fireEvent.click(screen.getByRole("button", { name: "Generate image" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Generation is disabled.");
    expect(fetchImage).toHaveBeenCalledTimes(2);
    expect(JSON.parse(fetchImage.mock.calls[1][1].body)).toEqual({ name: original.name, ingredients: ["Rye flour"], style: "photo" });
    expect(getRecipes()[0]).toEqual(original);
  } finally {
    vi.unstubAllGlobals();
  }
});

it("duplicates a recipe without inheriting its bake history and deletes only the copy", () => {
  const detail = openDetail(original.id);
  expect(screen.getByText("Good rise")).toBeVisible();
  selectAction(original.name, "Duplicate");
  expect(screen.getByRole("heading", { name: "Edit recipe" })).toBeVisible();
  expect(screen.getByRole("textbox", { name: "Recipe name" })).toHaveValue("Kitchen rye (Copy)");
  const recipes = getRecipes();
  expect(recipes).toHaveLength(3);
  const [rye, second, copy] = recipes;
  expect(rye).toEqual(original);
  expect(second).toEqual(oat);
  expect(copy).toMatchObject({ name: "Kitchen rye (Copy)", description: original.description,
    notes: original.notes, tags: original.tags, bakeLog: [] });
  expect(copy.id).not.toBe(rye.id);
  expect(copy.ingredients).toEqual([{ ...original.ingredients[0], id: expect.any(String) }]);
  expect(copy.ingredients[0].id).not.toBe(original.ingredients[0].id);
  expect(copy.steps).toEqual([{ ...original.steps[0], id: expect.any(String) }]);
  expect(copy.steps[0].id).not.toBe(original.steps[0].id);
  expect(Date.parse(copy.createdAt)).toBeGreaterThan(Date.parse(original.createdAt));
  expect(copy.updatedAt).toBe(copy.createdAt);
  detail.unmount();

  openDetail(copy.id);
  selectAction(copy.name, "Delete");
  const confirm = within(screen.getByRole("alertdialog", { name: 'Delete "Kitchen rye (Copy)"?' }));
  fireEvent.click(confirm.getByRole("button", { name: "Delete" }));
  expect(screen.getByRole("heading", { name: "Recipe library" })).toBeVisible();
  expect(getRecipes()).toEqual([original, oat]);
});

it("browses adjacent recipes without wrapping and prints from both controls", () => {
  const print = vi.spyOn(window, "print").mockImplementation(() => {});
  const keyboardErrors: unknown[] = [];
  const recordError = (event: ErrorEvent) => {
    keyboardErrors.push(event.error);
    event.preventDefault();
  };
  window.addEventListener("error", recordError);
  try {
    openDetail(original.id);
    expect(document.title).toBe("Kitchen rye");
    expect(screen.getByText("warm", { selector: "strong" })).toBeVisible();
    expect(screen.getByRole("link", { name: "Edit" })).toHaveAttribute("href", "/recipe/rye");
    fireEvent.keyDown(window, { key: "ArrowLeft" });
    expect(screen.getByRole("heading", { name: "Kitchen rye" })).toBeVisible();
    fireEvent.keyDown(screen.getByLabelText("Ready time"), { key: "ArrowRight" });
    fireEvent.keyDown(window, { key: "ArrowRight", altKey: true });
    expect(screen.getByRole("heading", { name: "Kitchen rye" })).toBeVisible();
    fireEvent.keyDown(window, { key: "ArrowRight" });
    expect(screen.getByRole("heading", { name: "Oat tin" })).toBeVisible();
    expect(document.title).toBe("Oat tin");
    fireEvent.keyDown(window, { key: "ArrowRight" });
    expect(screen.getByRole("heading", { name: "Oat tin" })).toBeVisible();
    fireEvent.keyDown(window, { key: "ArrowLeft" });
    expect(screen.getByRole("heading", { name: "Kitchen rye" })).toBeVisible();

    fireEvent.keyDown(window, { key: "p" });
    expect(print).not.toHaveBeenCalled();
    fireEvent.keyDown(window, { key: "P", ctrlKey: true });
    expect(print).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByRole("button", { name: "Print" }));
    expect(print).toHaveBeenCalledTimes(2);
    expect(keyboardErrors).toEqual([]);
  } finally {
    window.removeEventListener("error", recordError);
    print.mockRestore();
  }
});
