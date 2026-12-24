import type { ReactNode } from "react";
import { Link, Navigate, useParams } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { AppHeader } from "@/components/AppHeader";
import { useLibraryPath } from "@/hooks/use-library-path";
import { useRecipes } from "@/hooks/use-recipes";
import { averageRating, compareRecipes, FIGURES, figureKeys, formatFigure } from "@/lib/experiment-analysis";
import { displayAmount, doughRatios, grams } from "@/lib/quantities";
import { countLabel, formatDuration, totalMinutes } from "@/lib/recipe";
import { cn } from "@/lib/utils";
import type { Ingredient, Recipe } from "@/types/recipe";

const signed = (value: number, format: (value: number) => string) => (value > 0 ? "+" : "−") + format(Math.abs(value));

function rating(recipe: Recipe) {
  const average = averageRating(recipe);
  return average === null ? "Not baked yet" : `${average} out of 5 (${countLabel(recipe.bakeLog.length, "bake")})`;
}

function Row({ label, before = "—", after = "—", change }: { label: string; before?: ReactNode; after?: ReactNode; change?: string | false }) {
  return (
    <tr className={cn("border-t align-top", change && "bg-accent text-accent-foreground")}>
      <th scope="row" className="py-2.5 pl-3 pr-2 text-left font-medium">
        {label}{change && <span className="block text-xs font-semibold tabular-nums">{change}</span>}
      </th>
      <td className="py-2.5 pr-2 tabular-nums">{before}</td>
      <td className="py-2.5 pr-3 tabular-nums">{after}</td>
    </tr>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <tbody>
      <tr><th colSpan={3} scope="colgroup" className="pb-2 pl-3 pt-6 text-left font-serif text-xl font-medium">{title}</th></tr>
      {children}
    </tbody>
  );
}

function Comparison({ before, after }: { before: Recipe; after: Recipe }) {
  const result = compareRecipes(before, after);
  const ratios = [doughRatios(before.ingredients), doughRatios(after.ingredients)];
  const minutes = [totalMinutes(before), totalMinutes(after)];

  function amount(side: 0 | 1, ingredient?: Ingredient) {
    if (!ingredient) return undefined;
    const share = ratios[side].percentage(ingredient);
    return <>{displayAmount(ingredient, 1).label || "—"}{share && <span className="block text-xs opacity-80">{share}%</span>}</>;
  }
  function ingredientChange(old?: Ingredient, next?: Ingredient) {
    if (!old || !next) return old ? "Removed" : "Added";
    const [from, to] = [grams(old), grams(next)];
    if (from !== null && to !== null) return Math.abs(to - from) >= 0.05 && signed(to - from, value => `${Number(value.toFixed(1))} g`);
    return displayAmount(old, 1).label !== displayAmount(next, 1).label && "Changed";
  }

  const ingredients = result.ingredients.map(pair => ({ ...pair, change: ingredientChange(pair.before, pair.after) }));
  const steps = result.steps.map(({ before: old, after: next }) => {
    const difference = old && next ? next.durationMinutes - old.durationMinutes : 0;
    const reworded = !!old && !!next && old.instructions.trim() !== next.instructions.trim();
    const change = !old ? "Added" : !next ? "Removed"
      : [difference && signed(difference, formatDuration), reworded && "New instructions"].filter(Boolean).join(" · ");
    return { old, next, reworded, change };
  });
  const same = !ingredients.some(row => row.change) && !steps.some(row => row.change);

  return (
    <>
      <p className="mt-2 text-muted-foreground">
        {same ? "Same ingredients and steps." : result.summary || "Only small changes. They are highlighted below."}
      </p>
      <div className="panel mt-6 !px-2 !pt-3 sm:!px-4">
        <table className="w-full table-fixed text-sm">
          <thead>
            <tr className="align-bottom">
              <td className="w-[36%]" />
              {[before, after].map(recipe => (
                <th key={recipe.id} scope="col" className="py-2 pr-2 text-left font-semibold">
                  <Link to={`/view/${recipe.id}`} className="text-primary underline-offset-4 hover:underline">{recipe.name}</Link>
                </th>
              ))}
            </tr>
          </thead>
          <Group title="At a glance">
            <Row label="Rating" before={rating(before)} after={rating(after)} />
            {figureKeys.map(figure => {
              const [from, to] = [result.before[figure], result.after[figure]];
              if (!from && !to) return null;
              return <Row key={figure} label={FIGURES[figure].label} before={formatFigure(figure, from)} after={formatFigure(figure, to)}
                change={from !== null && to !== null && from !== to && signed(to - from, value => formatFigure(figure, Number(value.toFixed(1))))} />;
            })}
            <Row label="Total time" before={formatDuration(minutes[0])} after={formatDuration(minutes[1])}
              change={minutes[0] !== minutes[1] && signed(minutes[1] - minutes[0], formatDuration)} />
          </Group>
          <Group title="Ingredients">
            {ingredients.map(({ before: old, after: next, change }) => (
              <Row key={old?.id ?? `added-${next?.id}`} label={(next ?? old)?.name ?? ""} before={amount(0, old)} after={amount(1, next)} change={change} />
            ))}
          </Group>
          <Group title="Steps">
            {steps.map(({ old, next, reworded, change }) => (
              <Row key={old?.id ?? `added-${next?.id}`} label={(next ?? old)?.name ?? ""} change={change}
                before={old && <>{formatDuration(old.durationMinutes)}{reworded && <span className="mt-1 block whitespace-pre-line">{old.instructions}</span>}</>}
                after={next && <>{formatDuration(next.durationMinutes)}{reworded && <span className="mt-1 block whitespace-pre-line">{next.instructions}</span>}</>} />
            ))}
          </Group>
        </table>
      </div>
    </>
  );
}

/** Shows two recipes side by side at /compare/:before/:after. */
export default function CompareRecipes() {
  const { before: beforeId, after: afterId } = useParams();
  const library = useLibraryPath();
  const { recipes } = useRecipes();
  const before = recipes.find(recipe => recipe.id === beforeId);
  const after = recipes.find(recipe => recipe.id === afterId);
  if (!before || !after) return <Navigate to={library} replace />;
  return (
    <>
      <AppHeader title={`${before.name} and ${after.name}`} />
      <main id="main" tabIndex={-1} className="page sm:pt-7">
        <Link to={library} className="mb-3 inline-flex min-h-8 items-center gap-2 text-sm font-medium text-muted-foreground hover:text-primary print:hidden">
          <ArrowLeft size={16} /> My recipes
        </Link>
        <h1>Compare recipes</h1>
        <Comparison before={before} after={after} />
      </main>
    </>
  );
}
