interface ConvertedIngredientMeasurement {
  amount: string;
  unit: string;
}

const UNICODE_FRACTIONS: Record<string, string> = {
  "½": "1/2",
  "¼": "1/4",
  "¾": "3/4",
  "⅓": "1/3",
  "⅔": "2/3",
  "⅛": "1/8",
  "⅜": "3/8",
  "⅝": "5/8",
  "⅞": "7/8",
};

const quantity = /(?:\d+\s+)?\d+\/\d+|\d+(?:[.,]\d+)?(?:\s*[½¼¾⅓⅔⅛⅜⅝⅞])?|[.,]\d+|[½¼¾⅓⅔⅛⅜⅝⅞]/;

// Match a range as one expression so conversion can never rewrite just the second endpoint.
export const measurement = new RegExp(String.raw`(?:${quantity.source})(?:\s*(?:[-–—]|to)\s*(?:${quantity.source}))?`, "i");

// "1,250" can mean either 1250 or 1.25. Leave it unchanged until the baker clarifies.
export const ambiguousAmount = (value: string) => /^[1-9]\d{0,2},\d{3}$/.test(value.trim());

const INGREDIENT_UNIT_MAP: Array<{
  unitPatterns: RegExp[];
  metricUnit: string;
  factor: number;
}> = [
  {
    unitPatterns: [/^teaspoons?$/i, /^tsp\.?$/i, /^tsps\.?$/i],
    metricUnit: "ml",
    factor: 4.92892,
  },
  {
    unitPatterns: [/^tablespoons?$/i, /^tbsp\.?$/i, /^tbsps\.?$/i],
    metricUnit: "ml",
    factor: 14.7868,
  },
  {
    unitPatterns: [/^cups?$/i],
    metricUnit: "ml",
    factor: 236.588,
  },
  {
    unitPatterns: [/^fluid ounces?$/i, /^fl\.?\s?oz\.?$/i],
    metricUnit: "ml",
    factor: 29.5735,
  },
  {
    unitPatterns: [/^pints?$/i, /^pt\.?$/i],
    metricUnit: "ml",
    factor: 473.176,
  },
  {
    unitPatterns: [/^quarts?$/i, /^qt\.?$/i],
    metricUnit: "ml",
    factor: 946.353,
  },
  {
    unitPatterns: [/^gallons?$/i, /^gal\.?$/i],
    metricUnit: "l",
    factor: 3.78541,
  },
  {
    unitPatterns: [/^ounces?$/i, /^oz\.?$/i],
    metricUnit: "g",
    factor: 28.3495,
  },
  {
    unitPatterns: [/^pounds?$/i, /^lbs?\.?$/i],
    metricUnit: "g",
    factor: 453.592,
  },
];

function normalizeNumericText(value: string): string {
  return value.replace(/[½¼¾⅓⅔⅛⅜⅝⅞]/g, (match) => ` ${UNICODE_FRACTIONS[match] ?? match}`);
}

function formatMetricValue(value: number, metricUnit: string): string {
  if (metricUnit === "g" || metricUnit === "ml") {
    // A small spoonful of yeast can be less than one millilitre.
    return value < 4 ? String(Number(value.toPrecision(3))) : String(Math.round(value));
  }

  if (metricUnit === "cm") {
    return value >= 10 ? String(Math.round(value)) : value.toFixed(1).replace(/\.0$/, "");
  }

  if (metricUnit === "l") {
    return value.toFixed(value < 10 ? 2 : 1).replace(/\.?0+$/, "");
  }

  return value.toFixed(2).replace(/\.?0+$/, "");
}

function parseFraction(part: string): number | null {
  const [numerator, denominator] = part.split("/");
  const num = Number.parseFloat(numerator);
  const den = Number.parseFloat(denominator);

  if (!Number.isFinite(num) || !Number.isFinite(den) || den === 0) {
    return null;
  }

  return num / den;
}

export function parseAmount(amount: string): number | null {
  if (ambiguousAmount(amount)) return null;
  const normalized = normalizeNumericText(amount)
    .replace(/,/g, ".")
    .trim();

  if (!/^(?:\d+\s+)?\d+\/\d+$|^(?:\d+\.?\d*|\.\d+)$/.test(normalized)) {
    return null;
  }

  const parts = normalized.split(/\s+/);
  let total = 0;

  for (const part of parts) {
    if (!part) continue;

    if (part.includes("/")) {
      const fraction = parseFraction(part);
      if (fraction === null) return null;
      total += fraction;
      continue;
    }

    const value = Number.parseFloat(part);
    if (!Number.isFinite(value)) {
      return null;
    }
    total += value;
  }

  return total > 0 ? total : null;
}

export function findIngredientUnitDefinition(unit: string) {
  const normalizedUnit = unit.trim();
  return INGREDIENT_UNIT_MAP.find((entry) =>
    entry.unitPatterns.some((pattern) => pattern.test(normalizedUnit)),
  );
}

export function convertIngredientMeasurementToMetric(
  amount: string,
  unit: string,
): ConvertedIngredientMeasurement {
  if (!amount || !unit || amount.includes("(") || unit.includes("(")) {
    return { amount, unit };
  }

  const parsedAmount = parseAmount(amount);
  const unitDefinition = findIngredientUnitDefinition(unit);

  if (!parsedAmount || !unitDefinition) {
    return { amount, unit };
  }

  const convertedValue = parsedAmount * unitDefinition.factor;
  if (!Number.isFinite(convertedValue)) return { amount, unit };
  const metricAmount = formatMetricValue(convertedValue, unitDefinition.metricUnit);
  const originalReference = `${amount} ${unit}`.trim();

  return {
    amount: metricAmount,
    unit: `${unitDefinition.metricUnit} (${originalReference})`,
  };
}

const temperature = new RegExp(String.raw`(?<![\w/.,–—-])(${measurement.source})\s*°?\s*F\b`, "gi");
const length = new RegExp(String.raw`(?<![\w/.,–—-])(${measurement.source})\s*-?\s*(?:inches|inch|in)\b`, "gi");
const dimensionContext = /^\s*(?:$|[.,;:)]|×|(?:x|apart|deep|thick|long|wide|tall|high|across|diameter|pans?|tins?|mou?lds?)\b)/i;
const inlineMeasurement = new RegExp(
  String.raw`(?<![\w/.,–—-])(${measurement.source})\s+(cups?|tablespoons?|tbsp\.?|tbsps\.?|teaspoons?|tsp\.?|tsps\.?|fluid ounces?|fl\.?\s?oz\.?|ounces?|oz\.?|pounds?|lbs?\.?)\b`, "gi",
);

export function convertTextMeasurementsToMetric(text: string): string {
  return text
    .replace(temperature, (match, value, offset, source) => {
      const fahrenheit = Number(value);
      if (source[offset - 1] === "(" || !Number.isFinite(fahrenheit)) return match;
      const celsius = (fahrenheit - 32) * 5 / 9;
      return Number.isFinite(celsius) ? `${Math.round(celsius)}°C (${match})` : match;
    })
    .replace(length, (match, value, offset, source) => {
      // “3 in each tin” is a count. Only expand a standalone “in” with a dimension cue.
      if (/\sin$/i.test(match) && !dimensionContext.test(source.slice(offset + match.length))) return match;
      const inches = parseAmount(value);
      if (source[offset - 1] === "(" || !inches || !Number.isFinite(inches * 2.54)) return match;
      return `${formatMetricValue(inches * 2.54, "cm")} cm (${match})`;
    })
    .replace(inlineMeasurement, (match, amount, unit, offset, source) => {
      if (source[offset - 1] === "(") return match;
      const converted = convertIngredientMeasurementToMetric(amount, unit);
      if (converted.amount === amount && converted.unit === unit) return match;
      return `${converted.amount} ${converted.unit}`;
    });
}
