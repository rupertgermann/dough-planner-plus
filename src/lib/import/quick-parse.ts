import { findIngredientUnitDefinition, measurement, parseAmount } from "./measurement-conversion";
import type { ImportedIngredient, ImportedRecipeDraft } from "./import-schema";
import { normalizeImportedRecipeDraft } from "./normalize-import";

const amountPrefix = new RegExp(String.raw`^(${measurement.source})\s*([^\s\d.,/%–—-].*)$`, "i");
const amountSuffix = new RegExp(String.raw`^(.+?)(?:\s*[:–—]\s*|\s+-\s+|\s+)(${measurement.source})\s*(fl\.?\s*oz\.?|fluid ounces?|\S+)$`, "i");
const duration = new RegExp(
  String.raw`(\bevery\s+)?(${measurement.source})\s*(days?|hours?|hrs?|h|minutes?|mins?|m)\b`, "gi",
);
const stepsHeading = /^(instructions?|directions?|method|steps?)\s*:?$/i;
const stepNumber = /^(?:step\s+\d+\b\s*[:.)–-]?|\d+[.):](?!\d))\s*/i;
const bullet = /^[-•*]\s*/;
const otherUnits = /^(?:mg|kg|gr?|(?:kilo)?grams?|ml|l|(?:milli)?lit(?:er|re)s?|small|medium|large|pinch(?:es)?|packets?|sachets?|cloves?)$/i;

function parseDuration(line: string) {
  const compact = line.replace(/(\d)h(\d{1,2})\s*(?:minutes?|mins?|m)?\b/gi, "$1h $2m");
  const parts = Array.from(compact.matchAll(duration));
  const factor = (unit: string) => /^d/i.test(unit) ? 1440 : /^h/i.test(unit) ? 60 : 1;
  const spans: { minutes: number; range: boolean }[] = [];
  for (let i = 0; i < parts.length; i++) {
    const [text, every, amount, unit] = parts[i];
    const bounds = amount.split(/[-–—]|to/i).map(value => parseAmount(value) ?? 0);
    let minutes = Math.min(...bounds) * factor(unit);
    // “1 hour, 15 minutes” is one duration. “30 minutes, 20 minutes for rolls” gives alternatives.
    const next = parts[i + 1];
    if (next && !next[1] && factor(next[3]) < factor(unit) && /^\d+$/.test(next[2])) {
      const between = compact.slice(parts[i].index + text.length, next.index);
      if (/^\s*,?\s*(?:and\s*)?$/i.test(between)) {
        minutes += Number(next[2]) * factor(next[3]);
        i++;
      }
    }
    if (!every) spans.push({ minutes, range: bounds.length > 1 });
  }
  const first = spans[0];
  if (!first) return { minutes: 0, warning: parts.length ? "only gives a repeat interval. Add the total time if you know it." : "" };
  const warning = spans.length > 1 ? "lists several times. The timer uses the first one."
    : first.range ? "gives a time range. The timer uses the shorter time." : "";
  return { minutes: Math.round(first.minutes), warning };
}

function stepName(text: string) {
  if (text.length <= 50) return text;
  const firstClause = text.split(/[,;:.!?]\s+|\s+(?:and|then)\s+/i)[0];
  return firstClause.length <= 50 ? firstClause : text.slice(0, 49).replace(/\s+\S*$/, "") + "…";
}

function parseIngredient(line: string): ImportedIngredient {
  const isUnit = (unit: string) => otherUnits.test(unit) || findIngredientUnitDefinition(unit);
  const parts = line.match(amountPrefix);
  if (!parts) {
    const tail = line.replace(/\s+/g, " ").match(amountSuffix);
    if (tail && isUnit(tail[3])) return { name: tail[1], amount: tail[2], unit: tail[3] };
    return { name: line, amount: "", unit: "" };
  }

  const [, amount, rest] = parts;
  const pair = rest.match(/^(fl\.?\s*oz\.?|fluid ounces?|\S+)\s+(?:of\s+)?(.+)$/i);
  if (pair && isUnit(pair[1])) {
    return { name: pair[2], amount, unit: pair[1] };
  }
  return { name: rest, amount, unit: "" };
}

export function quickParseRecipeText(text: string): ImportedRecipeDraft {
  const lines = text.split(/\r?\n/).map(line => line.trim().replace(/^#{1,6}\s+/, "").replace(/^\*\*(.+?)\*\*(:?)$/, "$1$2")).filter(Boolean);
  const ingredients: ImportedIngredient[] = [];
  const steps: ImportedRecipeDraft["steps"] = [];
  const notes: string[] = [];
  const warnings: string[] = [];
  const explicitSteps = lines.some(line => stepsHeading.test(line));
  let name = "";
  let section: "unknown" | "ingredients" | "steps" | "notes" = "unknown";

  for (const line of lines) {
    if (/^(ingredients?|what you need)\s*:?$/i.test(line)) {
      section = "ingredients";
    } else if (stepsHeading.test(line)) {
      section = "steps";
    } else if (/^(notes?|tips?)\s*:?$/i.test(line)) {
      section = "notes";
    } else if (section === "notes") {
      notes.push(line);
    } else {
      const content = line.replace(stepNumber, "").replace(bullet, "").trim();
      if (!content) continue;
      if (section !== "steps") {
        const item = parseIngredient(content);
        if (explicitSteps || !stepNumber.test(line) || item.unit) {
          if (section === "ingredients" || bullet.test(line) || item.amount) ingredients.push(item);
          else if (!name && line.length > 3 && line.length < 80 && !/^source url:/i.test(line)) name = line;
          continue;
        }
      }
      section = "steps";
      const { minutes, warning } = parseDuration(content);
      steps.push({ name: stepName(content), durationMinutes: minutes, instructions: content });
      if (warning) warnings.push(`Step ${steps.length} ${warning}`);
    }
  }

  return normalizeImportedRecipeDraft({
    name: name || "Imported Recipe",
    description: "",
    notes: notes.join("\n"),
    tags: [],
    ingredients,
    steps,
    warnings,
  });
}
