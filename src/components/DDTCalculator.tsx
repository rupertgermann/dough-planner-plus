import { useState } from "react";
import { Input } from "@/components/ui/input";
import type { Ingredient } from "@/types/recipe";

const labels = {
  target: "Target DDT", room: "Room", flour: "Flour", levain: "Levain", friction: "Friction",
};
const fields = Object.keys(labels) as Array<keyof typeof labels>;

export function DDTCalculator({ ingredients = [] }: { ingredients?: Ingredient[] }) {
  const [usePreferment, setUsePreferment] = useState(() =>
    ingredients.some(({ name }) => /starter|levain|pre-?ferment|poolish|biga|sponge|sourdough/i.test(name))
  );
  const [temperatures, setTemperatures] = useState({ target: "24", room: "22", flour: "22", levain: "22", friction: "2" });
  const visible = fields.filter(key => key !== "levain" || usePreferment);
  const complete = visible.every(key => temperatures[key] !== "" && Number.isFinite(Number(temperatures[key])));
  const { target, room, flour, levain, friction } = temperatures;
  const water = Number(target) * (usePreferment ? 4 : 3)
    - Number(room) - Number(flour) - (usePreferment ? Number(levain) : 0) - Number(friction);
  const warning = water < 0 || water > 50;

  return (
    <div className="space-y-4 pb-5 text-sm">
      <p className="text-muted-foreground">Find the water temperature for your desired dough temperature (DDT). Friction is the heat added by mixing.</p>
      <label className="flex cursor-pointer items-center gap-2">
        <input type="checkbox" checked={usePreferment} onChange={(event) => setUsePreferment(event.target.checked)}
          className="size-5 accent-primary" />
        Uses preferment / levain
      </label>
      <div className="grid grid-cols-2 items-end gap-3">
        {visible.map(key => (
          <div className="field" key={key}>
            <label htmlFor={`temp-${key}`}>{labels[key]} (°C)</label>
            <Input id={`temp-${key}`} type="number" step="any" inputMode="decimal" value={temperatures[key]}
              onChange={(event) => setTemperatures({ ...temperatures, [key]: event.target.value })} />
          </div>
        ))}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-muted px-4 py-3" role="status">
        {complete && Number.isFinite(water) ? <>
          <span>Use water at</span>
          <strong className={`text-xl tabular-nums ${warning ? "text-destructive" : "text-success"}`}>{water.toFixed(1)}°C</strong>
          {warning && <span className="w-full text-destructive">This is out of practical range. Check your temperatures.</span>}
        </> : "Enter each temperature to see the result."}
      </div>
      <p className="text-xs text-muted-foreground">Water = DDT×{usePreferment ? "4 − Room − Flour − Levain" : "3 − Room − Flour"} − Friction</p>
    </div>
  );
}
