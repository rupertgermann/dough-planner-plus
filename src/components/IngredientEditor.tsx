import { useState } from "react";
import { flushSync } from "react-dom";
import { Calculator, Plus, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { ambiguousAmount } from "@/lib/import/measurement-conversion";
import { baseUnit, doughRatios } from "@/lib/quantities";
import { useRemoveRow } from "@/hooks/use-remove-row";
import { generateId } from "@/lib/storage";
import type { Ingredient } from "@/types/recipe";

export function IngredientEditor({ ingredients, onChange, problem }: {
  ingredients: Ingredient[];
  onChange: (items: Ingredient[]) => void;
  problem?: { field: string; message: string };
}) {
  const { hasFlour, totalFlour, percentage } = doughRatios(ingredients);

  const [automatic, setAutomatic] = useState(() => ingredients.every(item => !item.percentage || item.percentage === percentage(item)));

  function replace(next: Ingredient[], calculateAll = false) {
    // Keep calculated values implicit until the baker chooses to store them.
    if (!calculateAll && (!automatic || next.every(item => item.percentage === undefined))) return onChange(next);
    const ratios = doughRatios(next);
    onChange(next.map(item => !calculateAll && item.percentage === undefined
      ? item
      : { ...item, percentage: ratios.percentage(item) }));
  }

  const remove = useRemoveRow("ingredient", ingredients, replace);

  function calculate() {
    if (!hasFlour) {
      toast.error("Add an ingredient with flour in the name to calculate percentages.");
    } else if (totalFlour === null) {
      toast.error("Use a weight like grams or kilograms for each flour.");
    } else if (totalFlour <= 0) {
      toast.error("Flour weight must be greater than 0");
    } else {
      setAutomatic(true);
      replace(ingredients, true);
      toast.success(`Calculated percentages based on ${Number(totalFlour.toFixed(2))} g total flour`);
    }
  }

  function add() {
    const index = ingredients.length;
    flushSync(() => onChange([...ingredients, { id: generateId(), name: "", amount: "", unit: "" }]));
    document.getElementById(`ingredient-${index}-name`)?.focus();
  }

  return (
    <section className="panel [container-type:inline-size]" aria-labelledby="ingredient-heading">
      <div className="section-head">
        <h2 id="ingredient-heading">Ingredients</h2>
        <Button size="sm" variant="ghost" title="Calculate baker’s percentages from flour weight" onClick={calculate}
          className="-mr-2 text-primary"><Calculator /> Calc %</Button>
      </div>
      {ingredients.length > 0 && (
        <div className="ingredient-labels mb-1.5 mt-5 gap-2 text-xs font-medium text-muted-foreground">
          <span>Ingredient</span><span>Amount</span><span>Unit</span><span>Baker’s %</span>
        </div>
      )}
      <ul>
        {ingredients.map((item, index) => {
          const unit = baseUnit(item.unit);
          const source = unit === item.unit.trim() ? "" : item.unit.trim().slice(unit.length).trim().slice(1, -1);
          const ambiguous = ambiguousAmount(item.amount);
          const invalid = problem?.field === `ingredient-${index}-name`;
          function update(change: Partial<Ingredient>) {
            if ("percentage" in change) {
              setAutomatic(false);
              onChange(ingredients.map(current => current === item
                ? { ...current, ...change }
                : { ...current, percentage: current.percentage ?? percentage(current) }));
            } else {
              replace(ingredients.map(current => current === item ? { ...current, ...change } : current));
            }
          }
          return (
            <li key={item.id} className="ingredient-row grid items-center gap-2">
              <Input aria-label={`Ingredient ${index + 1} name`} placeholder="Ingredient name"
                value={item.name} id={`ingredient-${index}-name`} aria-invalid={invalid} aria-describedby={invalid ? "ingredient-error" : undefined}
                onChange={event => update({ name: event.target.value })} />
              <div className="ingredient-measures col-span-full gap-2">
                <label className="field"><span className="text-xs text-muted-foreground">Amount</span>
                  <Input aria-label={`Ingredient ${index + 1} amount`} aria-describedby={ambiguous ? `amount-help-${index}` : undefined} placeholder="Amount" className="px-2.5 tabular-nums"
                    value={item.amount} onChange={event => update({ amount: event.target.value, unit })} />
                </label>
                <label className="field"><span className="text-xs text-muted-foreground">Unit</span>
                  <Input aria-label={`Ingredient ${index + 1} unit`} placeholder="Unit" className="px-2.5"
                    value={source ? unit : item.unit} aria-describedby={source ? `unit-source-${index}` : undefined}
                    onChange={event => update({ unit: event.target.value })} list="ingredient-units" />
                </label>
                <label className="field"><span className="text-xs text-muted-foreground">Baker’s %</span>
                  <Input aria-label={`Ingredient ${index + 1} baker’s percentage`} placeholder="%" inputMode="decimal" className="px-2.5 tabular-nums"
                    value={automatic ? percentage(item) : item.percentage ?? ""} onChange={event => update({ percentage: event.target.value })} />
                </label>
              </div>
              <Button variant="ghost" size="icon" className="[grid-column:-2] row-start-1 size-9 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                aria-label={item.name ? `Remove ingredient ${item.name}` : "Remove unnamed ingredient"} onClick={() => remove(index)}>
                <X />
              </Button>
              {source && <p id={`unit-source-${index}`} className="col-span-full text-xs text-muted-foreground sm:-mt-1">Converted from {source}</p>}
              {ambiguous && <p id={`amount-help-${index}`} className="col-span-full text-sm text-warning">
                Enter {item.amount.replace(",", "")} or {Number(item.amount.replace(",", "."))} to include this amount in calculations.
              </p>}
              {invalid && <p id="ingredient-error" role="alert" className="col-span-full text-sm text-destructive">{problem.message}</p>}
            </li>
          );
        })}
      </ul>
      {!automatic && <p className="mt-2 text-xs text-muted-foreground">Using manual percentages. Select Calc % to update them from the weights.</p>}
      <datalist id="ingredient-units">
        {["g", "kg", "ml", "l", "tsp", "tbsp", "cup", "oz", "lb"].map(unit => <option key={unit} value={unit} />)}
      </datalist>
      <Button id="add-ingredient" variant="outline" className="mt-2 w-full border-dashed sm:mt-4" onClick={add}><Plus /> Add ingredient</Button>
    </section>
  );
}
