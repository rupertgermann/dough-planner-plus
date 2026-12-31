import { useEffect, useState } from "react";
import { Input } from "@/components/ui/input";
import { parseAmount } from "@/lib/import/measurement-conversion";
import { baseUnit } from "@/lib/quantities";
import type { Ingredient } from "@/types/recipe";

const COST_STORAGE_KEY = "bread-planner-ingredient-costs";
type Prices = Record<string, number>;

function loadCosts(): Prices {
  try {
    const raw = JSON.parse(localStorage.getItem(COST_STORAGE_KEY) || "{}");
    return Object.fromEntries(Object.entries(raw).filter(([, value]) =>
      typeof value === "number" && Number.isFinite(value) && value >= 0
    )) as Prices;
  } catch {
    return {};
  }
}

interface Props {
  ingredients: Ingredient[];
  scale: number;
  recipeId?: string;
}

export function BatchCost({ ingredients, scale }: Props) {
  const [prices, setPrices] = useState(loadCosts);
  const [error, setError] = useState(false);
  useEffect(() => {
    function sync(event: StorageEvent) {
      if (event.key === COST_STORAGE_KEY || event.key === null) setPrices(loadCosts());
    }
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, []);

  const rows = ingredients.map(ingredient => {
    const unit = baseUnit(ingredient.unit) || "item";
    const name = ingredient.name.trim().toLowerCase();
    const key = JSON.stringify([name, unit.toLowerCase()]);
    // Older versions stored one price per name, for whatever unit the recipe used.
    const price = prices[key] ?? prices[name];
    const unitUnknown = price !== undefined && prices[key] === undefined && unit.toLowerCase() !== "g";
    const amount = parseAmount(ingredient.amount);
    const subtotal = amount && price ? amount * scale * price : 0;
    return { ingredient, key, price, unit, unitUnknown, subtotal, amount };
  });
  const total = rows.reduce((sum, { subtotal }) => sum + subtotal, 0);

  function setPrice(key: string, value: string) {
    const price = Number(value);
    if (!Number.isFinite(price) || price < 0) return;
    const next = { ...(error ? prices : loadCosts()), [key]: price };
    if (value === "") {
      delete next[key];
      const [name, unit] = JSON.parse(key);
      // An older price would reappear here. Keep it only for recipes that weigh this ingredient in grams.
      if (unit !== "g" && next[name] !== undefined) next[JSON.stringify([name, "g"])] ??= next[name];
      delete next[name];
    }
    setPrices(next);
    try {
      localStorage.setItem(COST_STORAGE_KEY, JSON.stringify(next));
      setError(false);
    } catch {
      setError(true);
    }
  }

  return (
    <div className="space-y-3 pb-5 text-sm [container-type:inline-size]">
      <p className="text-muted-foreground">Enter prices per unit in one currency. Prices are shared across recipes on this device. {scale !== 1 && <span>({scale}×)</span>}</p>
      <div className="cost-row text-xs text-muted-foreground">
        <span>Ingredient</span><span>Unit price</span><span className="text-right">Subtotal</span>
      </div>
      {rows.map(({ ingredient, key, price, unit, subtotal, amount }) => (
        <div key={ingredient.id} className="cost-row items-center tabular-nums">
          <label htmlFor={`cost-${ingredient.id}`}>{ingredient.name}</label>
          <div className="grid min-w-0 gap-0.5">
            <Input id={`cost-${ingredient.id}`} type="number" inputMode="decimal" step="any" min="0"
              aria-label={`Price of ${ingredient.name} per ${unit}`} placeholder="0.00"
              value={price ?? ""} onChange={event => setPrice(key, event.target.value)}
              className="h-10 px-2" />
            <span className="text-xs text-muted-foreground">per {unit}</span>
          </div>
          <span className="text-right" title={!amount ? "Enter a numeric amount in the recipe to include this ingredient." : undefined}>
            {subtotal > 0 ? subtotal.toFixed(2) : "—"}
          </span>
        </div>
      ))}
      {rows.some(row => row.unitUnknown) && <p className="text-xs text-muted-foreground">Some prices were saved without a unit. Check that they match the unit shown.</p>}
      {total > 0 && <>
        <div className="flex items-center justify-between gap-3 rounded-md bg-muted px-4 py-3" role="status">
          <span>Total cost</span>
          <strong className="text-xl tabular-nums text-success">{total.toFixed(2)}</strong>
        </div>
        {rows.some(row => !row.subtotal) && <p className="text-xs text-muted-foreground">Only ingredients with a quantity and a price are counted.</p>}
      </>}
      {error && <p role="alert" className="text-destructive">Prices couldn’t be saved on this device.</p>}
    </div>
  );
}
