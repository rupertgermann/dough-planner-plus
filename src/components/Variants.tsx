import { useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { CornerDownRight, GitFork, Star } from "lucide-react";
import { useCreateVariant } from "@/hooks/use-create-variant";
import { useLibraryPath } from "@/hooks/use-library-path";
import {
  applySuggestion, averageRating, describeChange, FIGURES, figureRanges, findPatterns, formatFigure, MIN_RATED, recipeFigures, suggestVariant,
} from "@/lib/experiment-analysis";
import { familyTree, nextVariantName } from "@/lib/lineage";
import { countLabel } from "@/lib/recipe";
import type { Recipe } from "@/types/recipe";
import { Button } from "./ui/button";
import { VariantDialog } from "./VariantDialog";

const formatRange = ({ figure, min, max }: ReturnType<typeof figureRanges>[number]) =>
  min === max ? formatFigure(figure, min) : `${formatFigure(figure, min)} to ${formatFigure(figure, max)}`;

function Insights({ recipe, recipes, family }: { recipe: Recipe; recipes: Recipe[]; family: Recipe[] }) {
  const create = useCreateVariant();
  const figures = recipeFigures(recipe);
  const tried = figureRanges(family).filter(({ min, max }) => min !== max);
  const rated = family.flatMap(member => {
    const rating = averageRating(member);
    return rating === null ? [] : [{ member, rating }];
  }).sort((a, b) => b.rating - a.rating);
  const best = rated.filter(({ rating }) => rating >= Math.max(4, rated[0].rating - 0.5)).slice(0, 3).map(({ member }) => member);
  const patterns = findPatterns(family).slice(0, 3);
  const suggestion = suggestVariant(recipe, family);

  return (
    <div className="min-w-0 space-y-5 text-sm">
      {tried.length > 0 && (
        <div>
          <h3 className="mb-2 font-semibold">Tried so far</h3>
          <dl className="space-y-2.5">
            {tried.map(range => {
              const value = figures[range.figure];
              return (
                <div key={range.figure}>
                  <div className="flex justify-between gap-3">
                    <dt className="text-muted-foreground">{FIGURES[range.figure].label}</dt>
                    <dd className="tabular-nums">{formatRange(range)}<span className="sr-only">, this recipe {formatFigure(range.figure, value)}</span></dd>
                  </div>
                  <div aria-hidden className="mx-1.5 mt-1.5 h-1.5 rounded-full bg-secondary">
                    {value !== null && <div className="relative -top-[3px] size-3 -translate-x-1/2 rounded-full bg-primary"
                      style={{ left: `${(value - range.min) / (range.max - range.min) * 100}%` }} />}
                  </div>
                </div>
              );
            })}
          </dl>
          <p aria-hidden className="mt-2 text-xs text-muted-foreground">The dot marks this recipe.</p>
        </div>
      )}
      {best.length > 0 && (
        <div>
          <h3 className="mb-1 font-semibold">Best-rated {best.length === 1 ? "version" : "versions"}</h3>
          <p className="text-muted-foreground">{figureRanges(best).filter(({ max }) => max > 0)
            .map(range => `${FIGURES[range.figure].label} ${formatRange(range)}`).join(" · ") || best[0].name}</p>
        </div>
      )}
      <div>
        <h3 className="mb-1 font-semibold">What went with better ratings</h3>
        {rated.length < MIN_RATED ? (
          <p className="text-muted-foreground">Log a bake for at least {MIN_RATED} versions to see patterns. You have {rated.length}.</p>
        ) : patterns.length ? <>
          <ul className="space-y-1">
            {patterns.map(({ figure, r, versions }) => (
              <li key={figure}>
                {describeChange(figure, r)}{" "}
                <span className="text-muted-foreground tabular-nums">(r = {r.toFixed(2)}, {versions} versions)</span>
              </li>
            ))}
          </ul>
          <p className="mt-1 text-xs text-muted-foreground">With this few bakes, treat it as a hint.</p>
        </> : <p className="text-muted-foreground">No clear pattern yet.</p>}
      </div>
      {suggestion && (
        <div className="rounded-md bg-secondary p-4 text-secondary-foreground">
          <h3 className="font-semibold">Try next</h3>
          <p className="mb-3 mt-1">{suggestion.note}.</p>
          <Button size="sm" onClick={() => create(recipe.id, nextVariantName(recipe, recipes), suggestion.note,
            current => applySuggestion(current, suggestion))}><GitFork /> Create this variant</Button>
        </div>
      )}
    </div>
  );
}

/** The recipe's family with ratings, comparisons and the next change to try. */
export function Variants({ recipe, recipes }: { recipe: Recipe; recipes: Recipe[] }) {
  const library = useLibraryPath();
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const tree = useMemo(() => familyTree(recipes, recipe.id), [recipes, recipe.id]);
  const family = tree.map(branch => branch.recipe);
  const position = family.findIndex(member => member.id === recipe.id);
  const ratings = family.map(averageRating);
  const top = Math.max(...ratings.map(rating => rating ?? 0));
  const bakes = family.reduce((sum, member) => sum + member.bakeLog.length, 0);

  return (
    <section className="panel" aria-labelledby="variants-heading">
      <div className="section-head">
        <h2 id="variants-heading">Variants</h2>
        <Button ref={trigger} variant="outline" onClick={() => setOpen(true)}><GitFork /> Create variant</Button>
      </div>
      <VariantDialog recipe={recipe} open={open} onOpenChange={setOpen} trigger={trigger} />
      {family.length < 2 ? (
        <p className="mt-2 text-sm text-muted-foreground">Change one thing and keep this recipe as it is. Variants stay linked so you can compare how they bake.</p>
      ) : (
        <>
          <p className="text-sm text-muted-foreground">{countLabel(family.length, "version")} · {countLabel(bakes, "bake")}</p>
          <div className="mt-3 grid items-start gap-6 lg:grid-cols-[minmax(0,1.14fr)_minmax(0,0.86fr)] lg:gap-10">
            <ul className="divide-y" aria-label="Recipe family">
              {tree.map(({ recipe: member, depth }, index) => {
                const rating = ratings[index];
                const [before, after] = index < position ? [member, recipe] : [recipe, member];
                return (
                  <li key={member.id} className="flex items-start gap-2 py-3" style={{ paddingLeft: `${Math.min(depth, 5)}rem` }}>
                    {depth > 0 && <CornerDownRight aria-hidden size={16} className="mt-1 text-muted-foreground" />}
                    <div className="min-w-0 flex-1">
                      {member === recipe ? <span aria-current="page" className="font-semibold">{member.name}</span>
                        : <Link to={`/view/${member.id}`} state={{ library }} className="font-medium underline-offset-4 hover:text-primary hover:underline">{member.name}</Link>}
                      {member === recipe && <span className="ml-2 text-xs text-muted-foreground">This recipe</span>}
                      {member.forkNote && <p className="text-sm text-muted-foreground">{member.forkNote}</p>}
                      <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[13px] text-muted-foreground">
                        {rating === null ? "Not baked yet" : <>
                          <Star aria-hidden size={14} className="fill-current text-primary" />
                          <span className="tabular-nums">{rating} out of 5</span> · {countLabel(member.bakeLog.length, "bake")}
                          {rating === top && ratings.filter(value => value !== null).length > 1 && <span className="font-semibold text-success">Best</span>}
                        </>}
                      </p>
                    </div>
                    {member !== recipe && <Link to={`/compare/${before.id}/${after.id}`} state={{ library }} className="inline-link min-h-8"
                      aria-label={`Compare with ${member.name}`}>Compare</Link>}
                  </li>
                );
              })}
            </ul>
            <Insights recipe={recipe} recipes={recipes} family={family} />
          </div>
        </>
      )}
    </section>
  );
}
