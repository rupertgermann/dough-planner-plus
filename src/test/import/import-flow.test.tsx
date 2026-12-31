import { Readable } from "node:stream";
import { configure, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import App from "@/App";
import { getRecipes } from "@/lib/storage";
import handler from "../../../api/recipe-import";
import { RecipeImportError } from "../../../server/lib/recipe-import-error";

// Lazy-loaded pages and dialogs can take longer than the default second on a busy machine.
configure({ asyncUtilTimeout: 5_000 });
vi.setConfig({ testTimeout: 20_000 });

const { parseRecipeWithAI, fetchRecipeSource } = vi.hoisted(() => ({
  parseRecipeWithAI: vi.fn<typeof import("../../../server/lib/parse-recipe-with-ai").parseRecipeWithAI>(),
  fetchRecipeSource: vi.fn<typeof import("../../../server/lib/fetch-recipe-source").fetchRecipeSource>(),
}));
vi.mock("../../../server/lib/parse-recipe-with-ai", () => ({ parseRecipeWithAI }));
vi.mock("../../../server/lib/fetch-recipe-source", () => ({ fetchRecipeSource }));

const importFetch = vi.fn(async (url: string, init: RequestInit) => {
  const request = new Request(new URL(url, window.location.origin), init);
  const body = Readable.from([Buffer.from(await request.arrayBuffer())]);
  const headers = new Headers();
  let responseBody: string | null = null;
  const response = {
    statusCode: 200,
    setHeader: (name: string, value: string) => headers.set(name, value),
    end: (value: string) => { responseBody = value; },
  };

  await handler(Object.assign(body, { method: request.method }), response);
  return new Response(responseBody, { status: response.statusCode, headers });
});

async function expectImportResponse(status: number) {
  expect(importFetch).toHaveBeenCalledExactlyOnceWith("/api/recipe-import", expect.objectContaining({
    method: "POST",
    headers: { "content-type": "application/json" },
  }));
  const response = await importFetch.mock.results[0].value;
  expect(response.status).toBe(status);
  expect(response.headers.get("Content-Type")).toBe("application/json");
}

const originalUrl = window.location.href;
const originalHistoryState = window.history.state;

beforeEach(() => {
  localStorage.clear();
  window.history.replaceState(null, "", "/import");
  parseRecipeWithAI.mockReset();
  fetchRecipeSource.mockReset();
  importFetch.mockClear();
  vi.stubGlobal("fetch", importFetch);
});

afterEach(() => {
  vi.unstubAllGlobals();
  window.history.replaceState(originalHistoryState, "", originalUrl);
});

it("reviews, edits, and saves a successful recipe import", async () => {
  const library = getRecipes();
  const draft = {
    name: "Pan loaf",
    description: "A simple pan loaf",
    notes: "Proof until puffy.",
    tags: [],
    ingredients: [{ name: "Flour", amount: "500", unit: "g" }, { name: "Water", amount: "350", unit: "g" }],
    steps: [{ name: "Mix", durationMinutes: 10, instructions: "Mix until smooth." }],
    warnings: ["Check the mixing time."],
  };
  parseRecipeWithAI.mockResolvedValue(draft);
  render(<App />);
  await screen.findByRole("heading", { name: "Import recipe" });
  fireEvent.change(screen.getByRole("textbox"), {
    target: { value: "Pan loaf\n500 g flour\n350 g water\nMix for 10 min" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Import with AI" }));

  const name = await screen.findByRole("textbox", { name: "Recipe name" });
  expect(name).toHaveValue("Pan loaf");
  expect(screen.getByText("Source: AI")).toBeVisible();
  expect(screen.getByRole("heading", { name: "Review recipe" })).toBeVisible();
  expect(screen.getByText("Check the mixing time.")).toBeVisible();
  await expectImportResponse(200);
  expect(parseRecipeWithAI).toHaveBeenCalledExactlyOnceWith("Pan loaf\n500 g flour\n350 g water\nMix for 10 min", expect.objectContaining({ mode: "text" }));
  expect(getRecipes()).toEqual(library);

  const flourAmount = screen.getAllByPlaceholderText("Amount")[0];
  expect(flourAmount).toHaveValue("500");
  fireEvent.change(name, { target: { value: "Weekend pan loaf" } });
  fireEvent.change(flourAmount, { target: { value: "550" } });
  fireEvent.click(screen.getByRole("button", { name: "Save recipe" }));

  const savedRecipes = getRecipes();
  expect(savedRecipes.slice(0, -1)).toEqual(library);
  const saved = savedRecipes.at(-1);
  expect(saved).toMatchObject({
    name: "Weekend pan loaf",
    ingredients: [{ name: "Flour", amount: "550", unit: "g" }, draft.ingredients[1]],
    steps: draft.steps,
  });
  expect(window.location.pathname).toBe(`/view/${saved?.id}`);
  expect(await screen.findByRole("heading", { name: "Weekend pan loaf" })).toBeVisible();
  expect(await screen.findByText("Recipe saved.")).toBeVisible();
  expect(screen.getByText("550 g", { selector: "li > span" })).toBeVisible();
});

it("catches an invalid URL before sending it to the import service", async () => {
  const library = getRecipes();
  render(<App />);
  await screen.findByRole("heading", { name: "Import recipe" });
  fireEvent.click(screen.getByRole("button", { name: "Import URL" }));
  fireEvent.change(screen.getByRole("textbox", { name: "Recipe URL" }), {
    target: { value: "not-a-url" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Import from URL" }));

  expect(await screen.findByRole("alert")).toHaveTextContent(/Enter a full recipe page URL/);
  expect(importFetch).not.toHaveBeenCalled();
  expect(screen.getByRole("button", { name: "Import from URL" })).toBeEnabled();
  expect(screen.queryByRole("button", { name: "Save recipe" })).not.toBeInTheDocument();
  expect(getRecipes()).toEqual(library);
});

const quickParseText = "Kitchen loaf\nIngredients\n500 g flour\nInstructions\nMix for 10 min";

async function renderQuickParseDraft() {
  render(<App />);
  await screen.findByRole("heading", { name: "Import recipe" });
  fireEvent.change(screen.getByRole("textbox"), { target: { value: quickParseText } });
  fireEvent.click(screen.getByRole("button", { name: "Quick Parse" }));
}

it("validates pasted text and previews a quick-parse draft", async () => {
  render(<App />);
  await screen.findByRole("heading", { name: "Import recipe" });
  const pastedText = screen.getByRole("textbox");
  const quickParse = screen.getByRole("button", { name: "Quick Parse" });
  fireEvent.click(quickParse);
  expect(await screen.findByText("Paste a recipe first.")).toBeVisible();
  fireEvent.change(pastedText, { target: { value: "A note with no recipe" } });
  fireEvent.click(quickParse);
  expect(screen.getByRole("alert")).toHaveTextContent("Quick Parse needs ingredients and steps");
  fireEvent.change(pastedText, { target: { value: quickParseText } });
  fireEvent.click(quickParse);
  expect(screen.getByText("Source: Quick Parse")).toBeVisible();
  expect(screen.getByRole("heading", { name: "Review recipe" })).toBeVisible();
  expect(importFetch).not.toHaveBeenCalled();
});

it("edits recipe details and ingredient rows in a quick-parse draft", async () => {
  await renderQuickParseDraft();
  fireEvent.change(screen.getByRole("textbox", { name: "Description" }), { target: { value: "A light loaf" } });
  fireEvent.change(screen.getByRole("textbox", { name: "Notes" }), { target: { value: "Proof in the tin" } });
  fireEvent.click(screen.getByText("Sweet", { exact: true }));
  fireEvent.click(screen.getByText("Sweet", { exact: true }));
  fireEvent.click(screen.getByText("Rye", { exact: true }));

  fireEvent.click(screen.getByRole("button", { name: "Remove ingredient flour" }));
  expect(screen.queryByPlaceholderText("Ingredient name")).toBeNull();
  const addIngredient = screen.getByRole("button", { name: "Add ingredient" });
  fireEvent.click(addIngredient);
  fireEvent.click(addIngredient);
  for (const [index, label, value] of [
    [0, "Ingredient name", "Rye flour"], [0, "Amount", "470"], [0, "Unit", "g"],
    [1, "Ingredient name", "Water"], [1, "Amount", "340"], [1, "Unit", "ml"],
  ] as const) {
    fireEvent.change(screen.getAllByPlaceholderText(label)[index], { target: { value } });
  }
  fireEvent.click(addIngredient);
  fireEvent.click(screen.getByRole("button", { name: "Remove unnamed ingredient" }));
  expect(screen.getAllByPlaceholderText("Ingredient name")).toHaveLength(2);

  fireEvent.click(screen.getByRole("button", { name: "Save recipe" }));
  expect(getRecipes().at(-1)).toMatchObject({
    name: "Kitchen loaf", description: "A light loaf", notes: "Proof in the tin", tags: ["Rye"],
    ingredients: [{ name: "Rye flour", amount: "470", unit: "g" }, { name: "Water", amount: "340", unit: "ml" }],
  });
});

function removeStep(position: number) {
  fireEvent.keyDown(screen.getByRole("button", { name: `Step ${position} actions` }), { key: "Enter" });
  fireEvent.click(screen.getByRole("menuitem", { name: "Remove step" }));
}

it("edits step rows in a quick-parse draft", async () => {
  await renderQuickParseDraft();
  removeStep(1);
  expect(screen.queryByPlaceholderText("Step name")).toBeNull();
  const addStep = screen.getByRole("button", { name: "Add step" });
  fireEvent.click(addStep);
  fireEvent.click(addStep);
  for (const [index, label, value] of [
    [0, "Step name", "Mix"], [0, "0", "14"], [0, "Instructions", "Mix thoroughly"],
    [1, "Step name", "Bake"], [1, "0", "42"], [1, "Instructions", "Cool on a rack"],
  ] as const) {
    fireEvent.change(screen.getAllByPlaceholderText(label)[index], { target: { value } });
  }
  fireEvent.click(addStep);
  removeStep(3);
  expect(screen.getAllByPlaceholderText("Step name")).toHaveLength(2);

  fireEvent.click(screen.getByRole("button", { name: "Save recipe" }));
  expect(getRecipes().at(-1)?.steps).toMatchObject([
    { name: "Mix", durationMinutes: 14, instructions: "Mix thoroughly" },
    { name: "Bake", durationMinutes: 42, instructions: "Cool on a rack" },
  ]);
});

it("retains a corrected quick-parse draft when saving fails", async () => {
  const library = getRecipes();
  await renderQuickParseDraft();
  fireEvent.change(screen.getByRole("textbox", { name: "Recipe name" }), { target: { value: "Corrected kitchen loaf" } });
  const save = screen.getByRole("button", { name: "Save recipe" });
  const storage = vi.spyOn(Storage.prototype, "setItem").mockImplementationOnce(() => { throw new Error("Storage is full"); });
  try {
    fireEvent.click(save);
    expect(await screen.findByText("Storage is full")).toBeVisible();
    expect(window.location.pathname).toBe("/import");
    expect(getRecipes()).toEqual(library);
    expect(screen.getByRole("textbox", { name: "Recipe name" })).toHaveValue("Corrected kitchen loaf");
  } finally {
    storage.mockRestore();
  }

  fireEvent.click(save);
  expect(await screen.findByRole("heading", { name: "Corrected kitchen loaf" })).toBeVisible();
  expect(getRecipes().at(-1)?.name).toBe("Corrected kitchen loaf");
});

it("shows progress and then a JSON-LD preview when importing a URL", async () => {
  const url = "https://recipes.example/bread";
  fetchRecipeSource.mockResolvedValue({ url, contentType: "text/html", html:
    '<script type="application/ld+json">{"@type":"Recipe","name":"URL loaf","recipeIngredient":["500 g flour"],"recipeInstructions":["Mix - 12 min"]}</script>',
  });
  render(<App />);
  await screen.findByRole("heading", { name: "Import recipe" });
  fireEvent.click(screen.getByRole("button", { name: "Import URL" }));
  expect(screen.queryByRole("button", { name: "Quick Parse" })).not.toBeInTheDocument();
  const submit = screen.getByRole("button", { name: "Import from URL" });
  fireEvent.click(submit);
  expect(await screen.findByText("Enter a recipe URL first.")).toBeVisible();
  expect(importFetch).not.toHaveBeenCalled();

  fireEvent.change(screen.getByRole("textbox", { name: "Recipe URL" }), { target: { value: `  ${url}  ` } });
  fireEvent.click(submit);
  expect(screen.getByRole("status")).toHaveTextContent("Reading the recipe page");
  expect(screen.getByRole("button", { name: "Cancel" })).toBeEnabled();
  expect(await screen.findByRole("textbox", { name: "Recipe name" })).toHaveValue("URL loaf");
  expect(screen.getByText("Source: JSON-LD")).toBeVisible();
  expect(screen.getByRole("button", { name: "Save recipe" })).toBeEnabled();
  expect(fetchRecipeSource).toHaveBeenCalledExactlyOnceWith(url);
  expect(parseRecipeWithAI).not.toHaveBeenCalled();
});

it("shows an editable fallback draft and keeps both source inputs when switching modes", async () => {
  const library = getRecipes();
  const text = "Weeknight loaf\nIngredients\n400 g flour\nMethod\nMix for 15 min";
  parseRecipeWithAI.mockRejectedValue(new RecipeImportError("Extraction unavailable", 502, {
    allowQuickParseFallback: true,
  }));
  render(<App />);
  await screen.findByRole("heading", { name: "Import recipe" });
  fireEvent.change(screen.getByRole("textbox"), { target: { value: text } });
  fireEvent.click(screen.getByRole("button", { name: "Import URL" }));
  fireEvent.change(screen.getByRole("textbox", { name: "Recipe URL" }), {
    target: { value: "https://recipes.example/other" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Paste text" }));
  expect(screen.getByRole("textbox")).toHaveValue(text);
  fireEvent.click(screen.getByRole("button", { name: "Import with AI" }));

  expect(await screen.findByText("AI import failed, so quick parse was used instead.")).toBeVisible();
  expect(screen.getByText("Source: Quick Parse")).toBeVisible();
  expect(screen.getByRole("textbox", { name: "Recipe name" })).toHaveValue("Weeknight loaf");
  await expectImportResponse(200);
  expect(getRecipes()).toEqual(library);

  fireEvent.click(screen.getByRole("button", { name: "Back to source" }));
  fireEvent.click(screen.getByRole("button", { name: "Import URL" }));
  expect(screen.getByRole("textbox", { name: "Recipe URL" })).toHaveValue("https://recipes.example/other");
});

it("allows retry after a non-JSON response from the import endpoint", async () => {
  importFetch.mockResolvedValueOnce(new Response("Upstream error", { status: 502 }));
  render(<App />);
  await screen.findByRole("heading", { name: "Import recipe" });
  const submit = screen.getByRole("button", { name: "Import with AI" });
  fireEvent.click(submit);
  expect(await screen.findByText("Paste a recipe first.")).toBeVisible();
  fireEvent.change(screen.getByRole("textbox"), { target: { value: "A loaf recipe" } });
  fireEvent.click(submit);
  expect(screen.getByText("Reading ingredients and steps…")).toBeVisible();
  expect(await screen.findByText("Recipe import failed. Please try again.")).toBeVisible();
  expect(screen.getByRole("button", { name: "Import with AI" })).toBeEnabled();
  expect(screen.queryByRole("heading", { name: "Review recipe" })).not.toBeInTheDocument();
});

it("advertises POST when the import API rejects a different method", async () => {
  const response = await importFetch("/api/recipe-import", { method: "GET" });
  expect(response.status).toBe(405);
  expect(response.headers.get("Allow")).toBe("POST");
  expect(response.headers.get("Content-Type")).toBe("application/json");
  expect(await response.json()).toEqual({ error: "Method not allowed" });
});
