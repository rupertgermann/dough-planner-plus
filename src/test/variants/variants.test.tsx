import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import App from "@/App";
import { createVariant, deleteRecipe, duplicateRecipe, exportRecipesJSON, getRecipe, getRecipes, importRecipesFromJSON, saveRecipe } from "@/lib/storage";
import type { Recipe } from "@/types/recipe";
import { longer, root, wetter } from "./fixtures";
// Load the lazy pages up front so the first test doesn't wait for them.
import "@/pages/CompareRecipes";
import "@/pages/RecipeDetail";
import "@/pages/RecipeEditor";

vi.mock("sonner", async original => ({ ...await original<typeof import("sonner")>(), toast: { success: vi.fn(), error: vi.fn() } }));

const key = "bread-planner-recipes";
const other = { ...root, id: "other", name: "Bagels" };

function open(path: string, recipes: Recipe[]) {
  localStorage.setItem(key, JSON.stringify(recipes));
  window.history.replaceState(null, "", path);
  return render(<App />);
}

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem("bread-planner-seeded", "true");
});

it("keeps variant links when another recipe is saved and in backups, and ignores damaged links", () => {
  localStorage.setItem(key, JSON.stringify([root, wetter, other]));
  saveRecipe({ ...other, notes: "Boil longer" });
  expect(getRecipe("wetter")).toMatchObject({ parentId: "root", forkNote: "Open up the crumb" });
  const backup = exportRecipesJSON();
  localStorage.setItem(key, "[]");
  importRecipesFromJSON(backup);
  expect(getRecipe("wetter")).toEqual(wetter);
  localStorage.setItem(key, JSON.stringify([{ ...wetter, parentId: null, forkNote: 5 }]));
  expect(getRecipes()[0]).toMatchObject({ id: "wetter", parentId: undefined, forkNote: undefined });
});

it("links variants with an empty bake log, but not duplicates", () => {
  localStorage.setItem(key, JSON.stringify([root, wetter]));
  const variant = createVariant("wetter", "Cold loaf", "Overnight proof")!;
  expect(getRecipe(variant.id)).toMatchObject({ name: "Cold loaf", parentId: "wetter", forkNote: "Overnight proof", bakeLog: [] });
  expect(variant.ingredients[0]).toMatchObject({ name: "Bread flour", id: expect.not.stringMatching(/^flour$/) });
  expect(getRecipe(duplicateRecipe("wetter")!.id)?.parentId).toBeUndefined();
});

it("reconnects variants when a recipe between them is deleted", () => {
  localStorage.setItem(key, JSON.stringify([root, wetter, { ...longer, parentId: "wetter" }]));
  deleteRecipe("wetter");
  expect(getRecipe("longer")?.parentId).toBe("root");
  deleteRecipe("root");
  expect(getRecipe("longer")?.parentId).toBe("root");
});

it("creates a variant from the recipe page and keeps its link after editing", async () => {
  open("/view/root", [root]);
  fireEvent.click(await screen.findByRole("button", { name: "Create variant" }));
  const dialog = within(screen.getByRole("dialog"));
  expect(dialog.getByRole("textbox", { name: "Name" })).toHaveValue("Country Loaf (v2)");
  const submit = dialog.getByRole("button", { name: "Create and edit" });
  expect(submit).toBeDisabled();
  fireEvent.change(dialog.getByRole("textbox", { name: /What are you changing/ }), { target: { value: " More water " } });
  fireEvent.click(submit);

  const name = await screen.findByRole("textbox", { name: "Recipe name" });
  fireEvent.change(name, { target: { value: "Wet loaf" } });
  fireEvent.click(screen.getByRole("button", { name: "Save recipe" }));
  await screen.findByRole("heading", { name: "Wet loaf" });
  expect(getRecipes()[0]).toEqual(root);
  expect(getRecipes()[1]).toMatchObject({ name: "Wet loaf", parentId: "root", forkNote: "More water" });
  expect(screen.getByText("2 versions · 1 bake")).toBeVisible();
  expect(screen.getAllByRole("link", { name: "Country Loaf" })).toHaveLength(2);
});

it("shows the family with its best version and creates the suggested variant", async () => {
  open("/view/longer", [root, wetter, longer, other]);
  const family = within(await screen.findByRole("list", { name: "Recipe family" }));
  expect(family.getAllByRole("listitem").map(item => item.textContent)).toEqual([
    expect.stringContaining("2.5 out of 5"), expect.stringMatching(/Open up the crumb.*4\.6 out of 5.*Best/), expect.stringMatching(/This recipe.*3\.8 out of 5(?!.*Best)/),
  ]);
  expect(screen.getByText(/^More hydration/)).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Create this variant" }));
  await screen.findByRole("textbox", { name: "Recipe name" });
  const created = getRecipes().at(-1)!;
  expect(created).toMatchObject({ name: "Country Loaf (v4)", parentId: "longer", forkNote: "Increase hydration from 70% to 76%" });
  expect(created.ingredients[1]).toMatchObject({ name: "Water", amount: "380", unit: "g" });
});

it("explains how many versions still need a bake", async () => {
  open("/view/root", [root, wetter]);
  expect(await screen.findByText(/at least 3 versions to see patterns. You have 2\./)).toBeVisible();
  expect(screen.queryByText("Try next")).toBeNull();
});

it("compares a variant with its parent and returns to the library for a missing recipe", async () => {
  const view = open("/view/wetter", [root, { ...wetter, steps: [{ ...wetter.steps[0], instructions: "Fold twice." }] }]);
  fireEvent.click(await screen.findByRole("link", { name: "Compare with Country Loaf" }));
  await screen.findByRole("heading", { name: "Compare recipes" });
  expect(screen.getAllByRole("columnheader", { name: /^Country Loaf/ }).map(cell => cell.textContent)).toEqual(["Country Loaf", "Country Loaf (v2)"]);
  const row = (name: RegExp) => screen.getByRole("row", { name });
  expect(row(/^Water/)).toHaveTextContent("Water+30 g350 g70.0%0.38 kg76.0%");
  expect(row(/^Hydration/)).toHaveTextContent("Hydration+6%70%76%");
  expect(row(/^Bulk fermentation ?New/)).toHaveTextContent(/Stretch and fold\..*Fold twice\./);
  expect(row(/^Final proof/)).toHaveTextContent("Removed");
  view.unmount();
  open("/compare/root/gone", [root]);
  await waitFor(() => expect(window.location.pathname).toBe("/"));
});

it("groups families in the library and marks variants", async () => {
  open("/?sort=family", [longer, { ...wetter, name: "A wet one" }, other, { ...root, name: "Zopf" }]);
  const cards = await screen.findAllByRole("article");
  expect(cards.map(card => within(card).getByRole("heading").textContent)).toEqual(["Bagels", "Zopf", "Country Loaf (v3)", "A wet one"]);
  expect(cards.map(card => within(card).queryByText(/^v\d$/)?.textContent)).toEqual([undefined, undefined, "Variant v3", "Variant v2"]);
});
