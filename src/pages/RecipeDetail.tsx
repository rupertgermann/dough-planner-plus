import { useEffect, useMemo, useRef, useState } from "react";
import { Link, Navigate, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, ChevronDown, Clock3, Coins, GitFork, Pencil, Printer, Thermometer } from "lucide-react";
import { toast } from "sonner";
import { useLibraryPath } from "@/hooks/use-library-path";
import { AppHeader } from "@/components/AppHeader";
import { BakingSchedule } from "@/components/BakingSchedule";
import { BakeLog } from "@/components/BakeLog";
import { HydrationBadge } from "@/components/HydrationBadge";
import { BatchCost } from "@/components/BatchCost";
import { RecipeImage } from "@/components/RecipeImage";
import { DDTCalculator } from "@/components/DDTCalculator";
import MarkdownContent from "@/components/MarkdownContent";
import { RecipeMenu } from "@/components/RecipeMenu";
import { Variants } from "@/components/Variants";
import { Button } from "@/components/ui/button";
import { useKeyboardShortcuts } from "@/hooks/use-keyboard-shortcuts";
import { planKey, readPlan, scales, type BakePlan } from "@/lib/bake-plan";
import { displayAmount, doughRatios } from "@/lib/quantities";
import { countLabel, formatDuration, libraryRecipes, totalMinutes } from "@/lib/recipe";
import { useRecipes } from "@/hooks/use-recipes";
import { cn, revealField } from "@/lib/utils";
import { saveRecipeCover } from "@/lib/storage";
import type { Recipe, RecipeCover } from "@/types/recipe";

export default function RecipeDetail({ scheduleFirst = false }: { scheduleFirst?: boolean }) {
  const { id } = useParams();
  const navigate = useNavigate();
  const library = useLibraryPath();
  const { recipes, refresh } = useRecipes();
  const recipe = recipes.find(current => current.id === id);
  const matches = useMemo(() => libraryRecipes(recipes, new URLSearchParams(library.slice(1))), [recipes, library]);
  const index = matches.findIndex(current => current.id === id);

  useKeyboardShortcuts(useMemo(() => {
    function open(next?: Recipe) {
      if (next && index >= 0) navigate(`/${scheduleFirst ? "timetable" : "view"}/${next.id}`, { state: { library } });
    }
    return [
      { key: "p", ctrl: true, handler: () => window.print() },
      { key: "ArrowLeft", handler: () => open(matches[index - 1]) },
      { key: "ArrowRight", handler: () => open(matches[index + 1]) },
    ];
  }, [matches, navigate, library, index, scheduleFirst]));

  if (!recipe) return <Navigate to={library} replace />;
  return <RecipePage key={id} recipe={recipe} recipes={recipes} scheduleFirst={scheduleFirst} refresh={refresh} />;
}

function RecipePage({ recipe, recipes, scheduleFirst, refresh }: { recipe: Recipe; recipes: Recipe[]; scheduleFirst: boolean; refresh: () => void }) {
  const library = useLibraryPath();
  const [plan, setPlan] = useState(() => readPlan(recipe.id));
  const { scale } = plan;
  const { percentage, hydration, totalFlour } = useMemo(() => doughRatios(recipe.ingredients), [recipe.ingredients]);
  const showPercentages = totalFlour !== null && (!!totalFlour || recipe.ingredients.some(item => item.percentage?.trim()));
  const notes = recipe.notes.replace(/^\s*#{1,6}\s+notes\s*(?:\n|$)/i, "").trim();
  const editPath = `/recipe/${recipe.id}`;
  const parent = recipes.find(current => current.id === recipe.parentId);
  const imageNotice = useRef<string | number>();

  useEffect(() => () => {
    if (imageNotice.current !== undefined) toast.dismiss(imageNotice.current);
  }, []);

  function changeImage(cover: RecipeCover | undefined, previous: RecipeCover | undefined) {
    saveRecipeCover(recipe.id, previous, cover);
    refresh();
    imageNotice.current = toast.success(cover ? "Recipe image updated." : "Default image restored.", {
      id: "recipe-image",
      duration: 8000,
      action: {
        label: "Undo",
        onClick() {
          try {
            saveRecipeCover(recipe.id, cover, previous);
            refresh();
          } catch {
            toast.error("Couldn’t undo the change. The latest saved image is still in place.");
          }
        },
      },
    });
  }

  useEffect(() => {
    function sync(event: StorageEvent) {
      if (event.key === planKey(recipe.id) || event.key === null) setPlan(readPlan(recipe.id));
    }
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, [recipe.id]);

  function updatePlan(changes: Partial<BakePlan>) {
    const next = { ...readPlan(recipe.id), ...changes };
    setPlan(next);
    try {
      localStorage.setItem(planKey(recipe.id), JSON.stringify(next));
    } catch {
      toast.error("Changes to this baking plan couldn’t be saved on this device.");
    }
  }

  return (
    <>
      <AppHeader title={recipe.name}>
        <Button size="sm" variant="ghost" title="Print recipe" aria-label="Print" className="hidden sm:inline-flex h-10 w-10 p-0 sm:w-auto sm:px-3" onClick={() => window.print()}>
          <Printer /><span className="hidden sm:inline">Print</span>
        </Button>
        <Button size="sm" variant="ghost" asChild className="h-10 w-10 p-0 sm:w-auto sm:px-3">
          <Link to={editPath} state={{ library }} title="Edit recipe" aria-label="Edit"><Pencil /><span className="hidden sm:inline">Edit</span></Link>
        </Button>
        <RecipeMenu recipe={recipe} library={library} />
      </AppHeader>
      <main id="main" tabIndex={-1} className="page sm:pt-7" onClick={revealField}>
        <Link to={library} className="mb-3 inline-flex min-h-8 items-center gap-2 text-sm font-medium text-muted-foreground hover:text-primary print:hidden">
          <ArrowLeft size={16} /> My recipes
        </Link>
        <div className="mb-5 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 sm:mb-8 sm:gap-x-10 print:mb-4 print:block">
          <h1>{recipe.name}</h1>
          <RecipeImage recipe={recipe} onChange={changeImage} />
          <div className="col-span-2 min-w-0 sm:col-span-1">
            {(parent || recipe.forkNote) && <p className="mt-1.5 text-sm">
              <GitFork size={15} className="mr-1.5 inline text-muted-foreground" />
              {parent ? <>Variant of <Link to={`/view/${parent.id}`} state={{ library }} className="font-medium text-primary underline-offset-4 hover:underline">{parent.name}</Link></> : "Variant"}
              {recipe.forkNote && <span className="text-muted-foreground"> · {recipe.forkNote}</span>}
            </p>}
            {recipe.description && <p className="mt-1.5 max-w-3xl whitespace-pre-line text-pretty leading-relaxed text-muted-foreground print:mt-0 print:text-sm">{recipe.description}</p>}
            <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm font-medium print:mt-1">
              <span className="inline-flex items-center gap-1.5"><Clock3 size={16} />{totalMinutes(recipe) ? formatDuration(totalMinutes(recipe)) : "Untimed"}</span>
              <span>{countLabel(recipe.ingredients.length, "ingredient")}</span>
              <span>{countLabel(recipe.steps.length, "step")}</span>
              {hydration && <><HydrationBadge value={hydration} /><span className="hidden print:inline">{hydration}% hydration</span></>}
            </div>
          </div>
        </div>
        <nav className="recipe-jumps top-0 z-20 -mx-4 mb-5 flex flex-wrap justify-between gap-x-1 sm:justify-start sm:gap-x-5 border-y bg-background px-4 py-1 text-sm font-medium [@media(min-height:32rem)]:sticky sm:-mx-7 sm:px-7 lg:hidden print:hidden" aria-label="Jump to">
          <Link className="inline-link min-h-10" to="#ingredients" state={{ library }} replace>Ingredients</Link>
          <Link className="inline-link min-h-10" to="#schedule" state={{ library }} replace>Schedule</Link>
          <Link className="inline-link min-h-10" to="#bake-log" state={{ library }} replace>Bake log</Link>
          <Link className="inline-link min-h-10" to="#variants" state={{ library }} replace>Variants</Link>
        </nav>
        <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,0.86fr)_minmax(0,1.14fr)] lg:gap-7 print:block">
          <div className={cn("min-w-0 space-y-5 print:mb-4 print:space-y-3", scheduleFirst && "order-last lg:order-none")}>
            <section className="panel scroll-mt-5 [container-type:inline-size]" id="ingredients" tabIndex={-1} aria-labelledby="ingredients-heading">
              <div className="section-head">
                <h2 id="ingredients-heading">Ingredients</h2>
                {recipe.ingredients.length > 0 && (
                  <div className="grid w-[12.5rem] max-w-full grid-cols-5 items-center rounded-md bg-muted p-1 print:hidden" role="group" aria-label="Batch size">
                    {scales.map(value => (
                      <button key={value} aria-pressed={scale === value} onClick={() => updatePlan({ scale: value })}
                        className="min-h-9 whitespace-nowrap rounded-[7px] text-sm font-medium tabular-nums text-muted-foreground hover:text-foreground aria-pressed:bg-card aria-pressed:text-primary aria-pressed:shadow-sm">
                        {value}×
                      </button>
                    ))}
                  </div>
                )}
              </div>
              {scale !== 1 && <p className="hidden print:block">Scaled: {scale}×</p>}
              {recipe.ingredients.length ? (
                <>
                  <div className="ingredient-heading mt-5 flex gap-2 border-b pb-2 text-xs font-medium text-muted-foreground print:mt-1">
                    <span>Ingredient</span>
                    <div className="ml-auto flex gap-2 text-right"><span>Amount</span>{showPercentages && <span className="w-16">Baker’s %</span>}</div>
                  </div>
                  <ul className="divide-y" aria-label="Ingredients">
                    {recipe.ingredients.map(ingredient => {
                      const amount = displayAmount(ingredient, scale);
                      const pct = ingredient.percentage?.trim().replace(/%$/, "") || percentage(ingredient);
                      return (
                        <li key={ingredient.id} className="flex items-baseline gap-2 py-3 text-[15px] tabular-nums print:py-0.5 print:text-xs">
                          <span className="flex-1">{ingredient.name}</span>
                          <span className="max-w-[46%] text-right font-semibold">
                            {amount.unscaled ? <><span>{amount.label}</span><small className="block font-medium text-warning">Unscaled</small></> : amount.label || "—"}
                          </span>
                          {showPercentages && <span className="w-16 text-right text-sm text-muted-foreground print:text-xs">{pct ? `${pct}%` : "—"}</span>}
                        </li>
                      );
                    })}
                  </ul>
                </>
              ) : <Link to={`${editPath}#ingredient-0-name`} state={{ library }} className="inline-link mt-3 min-h-9">Add ingredients →</Link>}
              {totalFlour === null && <p className="mt-3 text-sm text-muted-foreground print:hidden">
                Add a weight for each flour to see baker’s percentages.
              </p>}
            </section>
            {notes && (
              <section className="panel">
                <h2 className="mb-3 text-[1.625rem] print:mb-1">Notes</h2>
                <MarkdownContent content={notes} className="recipe-notes text-sm leading-relaxed text-muted-foreground print:text-xs" />
              </section>
            )}
            <div className="divide-y rounded-lg border bg-card px-5 sm:px-6 print:hidden">
              <details className="disclosure">
                <summary><Thermometer size={18} className="text-primary" /> Water temperature <ChevronDown size={16} className="ml-auto" /></summary>
                <DDTCalculator ingredients={recipe.ingredients} />
              </details>
              {recipe.ingredients.length > 0 && (
                <details className="disclosure">
                  <summary><Coins size={18} className="text-primary" /> Batch cost <ChevronDown size={16} className="ml-auto" /></summary>
                  <BatchCost ingredients={recipe.ingredients} scale={scale} recipeId={recipe.id} />
                </details>
              )}
            </div>
          </div>
          <BakingSchedule recipe={recipe} target={plan.target} onTargetChange={target => updatePlan({ target })} />
        </div>
        <div id="bake-log" tabIndex={-1} className="mt-5 scroll-mt-5 lg:mt-7">
          <BakeLog recipe={recipe} onUpdated={refresh} />
        </div>
        <div id="variants" tabIndex={-1} className="mt-5 scroll-mt-5 lg:mt-7 print:hidden">
          <Variants recipe={recipe} recipes={recipes} />
        </div>
      </main>
    </>
  );
}
