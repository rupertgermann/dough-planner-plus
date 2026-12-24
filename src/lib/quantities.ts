import type { Ingredient } from "@/types/recipe";
import { findIngredientUnitDefinition, parseAmount } from "./import/measurement-conversion";

export const flour = /flour|mehl|farine|harina/i;
export const preferment = /starter|levain|poolish|pre-?ferment|biga|sauerteig|masa madre/i;
export function liquid(name: string) {
  return !preferment.test(name) && /water|wasser|\beau\b|agua|milk|milch|\blait\b|leche/i.test(name)
    && !/powder|dried|dry milk|milchpulver/i.test(name);
}

// Import adds the original amount after metric units, for example "ml (1 cup)".
export function baseUnit(unit: string) {
  return unit.replace(/^(g|ml|l)\s+\([\d.,/½¼¾⅓⅔⅛⅜⅝⅞ ].*\)$/i, "$1").trim();
}

/** Weight in grams, or null when the amount can't be converted. */
export function grams(ingredient: Ingredient) {
  if (/^0+(?:[.,]0+)?$/.test(ingredient.amount.trim())) return 0;
  const amount = parseAmount(ingredient.amount);
  if (!amount) return null;
  const unit = baseUnit(ingredient.unit).toLowerCase();
  if (/^(g|gr|grams?|gramm)$/.test(unit)) return amount;
  if (/^(kg|kilograms?)$/.test(unit)) return amount * 1000;
  if (unit === "mg") return amount / 1000;
  const imperial = findIngredientUnitDefinition(unit);
  if (imperial?.metricUnit === "g") return amount * imperial.factor;
  if (liquid(ingredient.name)) {
    if (/^(ml|millilit(er|re)s?)$/.test(unit)) return amount;
    if (/^(l|lit(er|re)s?)$/.test(unit)) return amount * 1000;
    if (imperial) return amount * imperial.factor * (imperial.metricUnit === "l" ? 1000 : 1);
  }
  return null;
}

export function doughRatios(ingredients: Ingredient[]) {
  const flours = ingredients.filter(item => flour.test(item.name) && !preferment.test(item.name));
  const liquids = ingredients.filter(item => liquid(item.name));
  const weights = new Map(ingredients.map(item => [item.id, grams(item)]));
  const sum = (items: Ingredient[]) => items.reduce((total, item) => total + (weights.get(item.id) ?? 0), 0);
  const unknown = (item: Ingredient) => weights.get(item.id) == null;
  const totalFlour = flours.some(unknown) ? null : sum(flours);
  const totalLiquid = liquids.some(unknown) ? null : sum(liquids);
  const hydration = totalFlour && totalLiquid ? ((totalLiquid / totalFlour) * 100).toFixed(1) : null;
  function percentage(ingredient: Ingredient) {
    const weight = weights.get(ingredient.id);
    return weight && totalFlour ? ((weight / totalFlour) * 100).toFixed(1) : "";
  }
  return { hasFlour: flours.length > 0, totalFlour, hydration, percentage };
}

export function displayAmount({ amount, unit }: Ingredient, scale: number) {
  const value = parseAmount(amount);
  if (scale === 1 || !value || !Number.isFinite(value * scale)) {
    const unscaled = scale !== 1 && /[1-9½¼¾⅓⅔⅛⅜⅝⅞]/.test(amount);
    return { label: [amount, unit].filter(Boolean).join(" "), unscaled };
  }
  const scaled = Number((value * scale).toPrecision(6));
  return { label: [scaled, baseUnit(unit)].filter(Boolean).join(" "), unscaled: false };
}
