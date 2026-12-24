import type { BakingStep, Ingredient, Recipe } from "@/types/recipe";
import { parseAmount } from "./import/measurement-conversion";
import { baseUnit, doughRatios, flour, grams, liquid, preferment } from "./quantities";
import { formatDuration } from "./recipe";

// `step` is the smallest change worth baking.
export const FIGURES = {
  hydration: { label: "Hydration", step: 5 },
  prefermentPct: { label: "Preferment", step: 5 },
  wholeGrainPct: { label: "Whole grain", step: 10 },
  bulkMinutes: { label: "Bulk fermentation", step: 30 },
  proofMinutes: { label: "Proof / retard", step: 30 },
};
export type Figure = keyof typeof FIGURES;
export type Figures = Record<Figure, number | null>;
export const figureKeys = Object.keys(FIGURES) as Figure[];

/** Two points always form a perfect line, so patterns need at least three baked versions. */
export const MIN_RATED = 3;

const wholeGrain = /whole[\s-]?(?:wheat|grain|meal)|vollkorn|rye|roggen/i;
const isFlour = ({ name }: Ingredient) => flour.test(name) && !preferment.test(name);
const isWholeGrain = (item: Ingredient) => isFlour(item) && wholeGrain.test(item.name);
const stepNames = {
  bulkMinutes: /bulk|fermentation|first rise|stockgare/i,
  proofMinutes: /proof|retard|(?:final|second|overnight) rise|stückgare/i,
};
const isTiming = (figure: Figure): figure is keyof typeof stepNames => figure in stepNames;
const round = (value: number) => Math.round(value * 10) / 10;

export function formatFigure(figure: Figure, value: number | null) {
  if (value === null) return "—";
  return isTiming(figure) ? formatDuration(value) : `${value}%`;
}

export function describeChange(figure: Figure, direction: number) {
  const [more, less] = isTiming(figure) ? ["Longer", "Shorter"] : ["More", "Less"];
  return `${direction > 0 ? more : less} ${FIGURES[figure].label.toLowerCase()}`;
}

/** The dough and timing figures variants are compared by. Null means the recipe doesn't say. */
export function recipeFigures({ ingredients, steps }: Pick<Recipe, "ingredients" | "steps">): Figures {
  const { totalFlour, hydration } = doughRatios(ingredients);
  function share(items: Ingredient[]) {
    const weights = items.map(grams);
    if (!totalFlour || weights.includes(null)) return null;
    return round(weights.reduce<number>((sum, weight) => sum + (weight ?? 0), 0) / totalFlour * 100);
  }
  function minutes(pattern: RegExp) {
    const matching = steps.filter(step => pattern.test(step.name));
    return matching.length ? matching.reduce((sum, step) => sum + step.durationMinutes, 0) : null;
  }
  return {
    hydration: hydration === null ? null : Number(hydration),
    prefermentPct: share(ingredients.filter(item => preferment.test(item.name))),
    wholeGrainPct: share(ingredients.filter(isWholeGrain)),
    bulkMinutes: minutes(stepNames.bulkMinutes),
    proofMinutes: minutes(stepNames.proofMinutes),
  };
}

/** The lowest and highest value of each figure across recipes that state it. */
export function figureRanges(recipes: Recipe[]) {
  const all = recipes.map(recipeFigures);
  return figureKeys.flatMap(figure => {
    const values = all.map(figures => figures[figure]).filter(value => value !== null);
    return values.length ? [{ figure, min: Math.min(...values), max: Math.max(...values) }] : [];
  });
}

export function averageRating({ bakeLog }: Recipe) {
  return bakeLog.length ? round(bakeLog.reduce((sum, bake) => sum + bake.rating, 0) / bakeLog.length) : null;
}

export interface Pair<T> {
  before?: T;
  after?: T;
}

// Recipes repeat names such as "Stretch and fold", so each row is matched once and in order.
function pairByName<T extends { name: string }>(before: T[], after: T[]): Pair<T>[] {
  const rest = [...after];
  const pairs: Pair<T>[] = before.map(item => {
    const index = rest.findIndex(other => other.name.trim().toLowerCase() === item.name.trim().toLowerCase());
    return { before: item, after: index < 0 ? undefined : rest.splice(index, 1)[0] };
  });
  return [...pairs, ...rest.map(item => ({ after: item }))];
}

/** Matches the ingredients and steps of two recipes and sums up the main differences in one line. */
export function compareRecipes(before: Recipe, after: Recipe) {
  const ingredients = pairByName<Ingredient>(before.ingredients, after.ingredients);
  const steps = pairByName<BakingStep>(before.steps, after.steps);
  const old = recipeFigures(before);
  const next = recipeFigures(after);
  const changes = figureKeys.flatMap(figure => {
    const [from, to] = [old[figure], next[figure]];
    return from === null || to === null || from === to ? [] : describeChange(figure, to - from);
  });
  for (const pair of ingredients) {
    if (!pair.before) changes.push(`Added ${pair.after?.name}`);
    if (!pair.after) changes.push(`Removed ${pair.before?.name}`);
  }
  return { ingredients, steps, before: old, after: next, summary: changes.slice(0, 4).join(" · ") };
}

export interface Pattern {
  figure: Figure;
  r: number;
  versions: number;
}

function correlation(points: { value: number; rating: number }[]) {
  const spread = (values: number[]) => {
    const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
    return values.map(value => value - mean);
  };
  // Without variation, rounding noise would look like a pattern.
  if (new Set(points.map(point => point.value)).size < 2 || new Set(points.map(point => point.rating)).size < 2) return 0;
  const xs = spread(points.map(point => point.value));
  const ys = spread(points.map(point => point.rating));
  const dot = (a: number[], b: number[]) => a.reduce((sum, value, index) => sum + value * b[index], 0);
  return dot(xs, ys) / Math.sqrt(dot(xs, xs) * dot(ys, ys));
}

/** Figures that moved together with the ratings in a family, strongest first. */
export function findPatterns(family: Recipe[]): Pattern[] {
  return figureKeys.flatMap(figure => {
    const points = family.flatMap(recipe => {
      const value = recipeFigures(recipe)[figure];
      const rating = averageRating(recipe);
      return value === null || rating === null ? [] : [{ value, rating }];
    });
    const r = points.length < MIN_RATED ? 0 : correlation(points);
    return Math.abs(r) < 0.4 ? [] : [{ figure, r, versions: points.length }];
  }).sort((a, b) => Math.abs(b.r) - Math.abs(a.r));
}

export interface Suggestion extends Pattern {
  current: number;
  target: number;
  note: string;
}

/** The next change to try, taken from the family's patterns and the problems of the latest bake. */
export function suggestVariant(recipe: Recipe, family: Recipe[]): Suggestion | null {
  const latest = [...recipe.bakeLog].sort((a, b) => Date.parse(b.date) - Date.parse(a.date))[0];
  const remarks = latest ? `${latest.notes} ${latest.changes}` : "";
  const dense = (latest?.crumbRating ?? 5) <= 2 || /dense|tight|closed crumb|gummy|dry|stiff|tough/i.test(remarks);
  const flat = (latest?.ovenSpring ?? 5) <= 2 || /flat|(?:weak|little) spring|spread/i.test(remarks);
  const priority: Partial<Record<Figure, number>> = {
    hydration: (dense ? 0.4 : 0) + (flat ? 0.3 : 0),
    bulkMinutes: (dense ? 0.4 : 0) + (flat ? 0.25 : 0),
    proofMinutes: flat ? 0.3 : 0,
  };
  const figures = recipeFigures(recipe);
  const byId = new Map(family.map(member => [member.id, member]));

  // Repeat the size of changes that already improved a variant over its parent.
  function improvement(figure: Figure, direction: number) {
    const gains = family.flatMap(variant => {
      const parent = byId.get(variant.parentId ?? "");
      const [from, to] = [parent && recipeFigures(parent)[figure], recipeFigures(variant)[figure]];
      const [was, is] = [parent && averageRating(parent), averageRating(variant)];
      if (from == null || to === null || was == null || is === null) return [];
      return is > was && Math.sign(to - from) === direction ? [Math.abs(to - from)] : [];
    });
    return Math.max(FIGURES[figure].step, gains.reduce((sum, gain) => sum + gain, 0) / (gains.length || 1));
  }

  const options = findPatterns(family).flatMap(pattern => {
    const { figure, r } = pattern;
    const current = figures[figure];
    if (current === null || (figure === "prefermentPct" && !current)) return [];
    const change = improvement(figure, Math.sign(r)) * Math.sign(r);
    const limit = figure === "wholeGrainPct" ? 100 : Infinity;
    const next = Math.min(limit, Math.max(0, current + change));
    const target = isTiming(figure) ? Math.round(next) : round(next);
    const tested = family.some(member => {
      const known = recipeFigures(member);
      return figureKeys.every(key => known[key] === (key === figure ? target : figures[key]));
    });
    if (target === current || tested) return [];
    const note = `${r > 0 ? "Increase" : "Decrease"} ${FIGURES[figure].label.toLowerCase()} from ${formatFigure(figure, current)} to ${formatFigure(figure, target)}`;
    return [{ ...pattern, current, target, note, score: Math.abs(r) + (priority[figure] ?? 0) }];
  });
  return options.sort((a, b) => b.score - a.score)[0] ?? null;
}

/** Applies a suggestion to the ingredients or steps. Hand-entered percentages of changed rows are dropped. */
export function applySuggestion(recipe: Recipe, { figure, current, target }: Pick<Suggestion, "figure" | "current" | "target">): Recipe {
  if (isTiming(figure)) {
    const index = recipe.steps.findIndex(step => stepNames[figure].test(step.name));
    return { ...recipe, steps: recipe.steps.map((step, i) => i === index
      ? { ...step, durationMinutes: Math.max(0, step.durationMinutes + target - current) } : step) };
  }

  const { totalFlour } = doughRatios(recipe.ingredients);
  if (!totalFlour) return recipe;
  let shift = (target - current) / 100 * totalFlour;
  const ingredients = [...recipe.ingredients];
  function add(matches: (item: Ingredient) => boolean, weight: number) {
    const index = ingredients.findIndex(item => matches(item) && grams(item));
    if (index < 0) return false;
    const item = ingredients[index];
    const [amount, before] = [parseAmount(item.amount) ?? 0, grams(item) ?? 1];
    ingredients[index] = {
      ...item, percentage: undefined, unit: baseUnit(item.unit),
      amount: String(Number((amount * Math.max(0, before + weight) / before).toPrecision(4))),
    };
    return true;
  }

  if (figure === "hydration") add(item => liquid(item.name), shift);
  if (figure === "prefermentPct") add(item => preferment.test(item.name), shift);
  if (figure === "wholeGrainPct") {
    const isRefined = (item: Ingredient) => isFlour(item) && !isWholeGrain(item);
    const source = ingredients.find(item => (shift > 0 ? isRefined : isWholeGrain)(item) && grams(item));
    shift = Math.sign(shift) * Math.min(Math.abs(shift), (source && grams(source)) ?? 0);
    if (!add(isWholeGrain, shift)) {
      ingredients.push({ id: crypto.randomUUID(), name: "Whole wheat flour", amount: String(Math.round(shift)), unit: "g" });
    }
    if (!add(isRefined, -shift)) {
      ingredients.push({ id: crypto.randomUUID(), name: "Bread flour", amount: String(Math.round(-shift)), unit: "g" });
    }
  }
  return { ...recipe, ingredients };
}
