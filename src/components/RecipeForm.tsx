import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { ArrowLeft, Check, Plus } from "lucide-react";
import { toast } from "sonner";
import { z } from "zod";
import { useLibraryPath } from "@/hooks/use-library-path";
import { AppHeader } from "./AppHeader";
import { IngredientEditor } from "./IngredientEditor";
import { RecipeImage } from "./RecipeImage";
import { StepsEditor } from "./StepsEditor";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Textarea } from "./ui/textarea";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "./ui/alert-dialog";
import { DraftSchema, generateId, getRecipe, saveRecipe } from "@/lib/storage";
import { revealField } from "@/lib/utils";
import { PRESET_TAGS, type Recipe, type RecipeDraft } from "@/types/recipe";
import { useKeyboardShortcuts } from "@/hooks/use-keyboard-shortcuts";
import { useSessionDraft } from "@/hooks/use-session-draft";

interface Review {
  source: string;
  warnings: string[];
  changeSource: () => void;
  clearSource: () => void;
}
const storedDraft = z.object({ fields: DraftSchema, base: z.string(), pendingTag: z.string().default("") });

function recipeFields({ name, cover, description, notes, tags, ingredients, steps }: Recipe): RecipeDraft {
  return { name, cover, description, notes, tags, ingredients, steps };
}

function newDraft(recipe?: Recipe) {
  const base = recipe ? recipeFields(recipe) : null;
  const fields = DraftSchema.parse({
    name: "", description: "", notes: "", tags: [], ...base,
    ingredients: base?.ingredients.length ? base.ingredients : [{ id: generateId(), name: "", amount: "", unit: "" }],
    steps: base?.steps.length ? base.steps : [{ id: generateId(), name: "", durationMinutes: 0, instructions: "" }],
  });
  return { fields, base: JSON.stringify(base), pendingTag: "" };
}

function validate({ name, ingredients, steps }: RecipeDraft) {
  if (!name.trim()) return { field: "name", message: "Please enter a recipe name" };
  const missing = ingredients.findIndex(item => !item.name.trim() && (item.amount.trim() || item.unit.trim() || item.percentage?.trim()));
  if (missing !== -1) return { field: `ingredient-${missing}-name`, message: `Enter a name for ingredient ${missing + 1} or remove the row.` };
  for (const [index, step] of steps.entries()) {
    if (!step.name.trim() && (step.instructions.trim() || step.durationMinutes)) {
      return { field: `step-${index}-name`, message: `Enter a name for step ${index + 1} or remove the row.` };
    }
    if (!Number.isSafeInteger(step.durationMinutes) || step.durationMinutes < 0 || step.durationMinutes * 60_000 > 8.64e15) {
      return { field: `step-${index}-duration`, message: `Use a duration of zero or more whole minutes for step ${index + 1}.` };
    }
  }
}

function withTag(tags: string[], text: string) {
  const trimmed = text.trim();
  const tag = PRESET_TAGS.find(value => value.toLowerCase() === trimmed.toLowerCase()) ?? trimmed;
  return !tag || tags.some(value => value.toLowerCase() === tag.toLowerCase()) ? tags : [...tags, tag];
}

function Tags({ tags, custom, onChange, setCustom }: {
  tags: string[];
  custom: string;
  onChange: (tags: string[]) => void;
  setCustom: (text: string) => void;
}) {
  function addTag() {
    onChange(withTag(tags, custom));
    setCustom("");
  }
  return (
    <fieldset className="min-w-0">
      <legend className="mb-2 text-sm font-medium">Tags</legend>
      <div className="flex flex-wrap gap-1.5">
        {Array.from(new Set([...PRESET_TAGS, ...tags])).map(tag => {
          const active = tags.includes(tag);
          return (
            <button type="button" className="chip" key={tag} aria-pressed={active}
              onClick={() => onChange(active ? tags.filter(value => value !== tag) : [...tags, tag])}>
              {tag}{!PRESET_TAGS.some(preset => tag === preset) && " ×"}
            </button>
          );
        })}
      </div>
      <div className="mt-3 flex gap-2">
        <Input aria-label="Custom tag" placeholder="Add custom tag…" value={custom} onChange={event => setCustom(event.target.value)}
          onKeyDown={event => {
            if (event.key === "Enter" && !event.nativeEvent.isComposing) {
              event.preventDefault();
              addTag();
            }
          }} />
        <Button size="icon" variant="outline" aria-label="Add tag" className="size-11" disabled={!custom.trim()} onClick={addTag}><Plus /></Button>
      </div>
    </fieldset>
  );
}

export function RecipeForm({ recipe, review }: { recipe?: Recipe; review?: Review }) {
  const navigate = useNavigate();
  const library = useLibraryPath();
  const [initial] = useState(() => newDraft(recipe));
  const key = "bread-planner-draft:" + (review ? "import" : recipe?.id ?? "new");
  const draft = useSessionDraft(key, initial, storedDraft);
  const fields = draft.value.fields;
  const [problem, setProblem] = useState<ReturnType<typeof validate>>();
  const [dialog, setDialog] = useState<"discard" | "conflict" | null>(null);
  const isEdit = recipe && !review;
  const title = review ? "Review recipe" : isEdit ? "Edit recipe" : "New recipe";
  const { state } = useLocation();
  const back = isEdit && !state?.fromLibrary ? `/view/${recipe.id}` : library;

  function update(change: Partial<RecipeDraft>) {
    setProblem(undefined);
    draft.setValue(current => ({ ...current, fields: { ...current.fields, ...change } }));
  }

  function discard() {
    draft.clear();
    review?.clearSource();
    navigate(back, { state: { library }, replace: true });
  }

  function save(asCopy = false) {
    const error = validate(fields);
    if (error) {
      setProblem(error);
      document.getElementById(error.field)?.focus();
      return;
    }
    try {
      const current = isEdit && !asCopy ? getRecipe(recipe.id) : null;
      if (isEdit && !asCopy && (!current || JSON.stringify(recipeFields(current)) !== draft.value.base)) {
        setDialog("conflict");
        return;
      }
      const now = new Date().toISOString();
      const saved: Recipe = {
        id: current?.id ?? generateId(),
        name: fields.name.trim(),
        cover: fields.cover,
        description: fields.description.trim(),
        notes: fields.notes.trim(),
        tags: withTag(fields.tags, draft.value.pendingTag),
        bakeLog: current?.bakeLog ?? [],
        parentId: (current ?? recipe)?.parentId,
        forkNote: (current ?? recipe)?.forkNote,
        ingredients: fields.ingredients.filter(item => item.name.trim()).map(item => ({
          ...item, name: item.name.trim(), amount: item.amount.trim(), unit: item.unit.trim(),
        })),
        steps: fields.steps.filter(step => step.name.trim()).map(step => ({ ...step, name: step.name.trim(), instructions: step.instructions.trim() })),
        createdAt: current?.createdAt ?? now,
        updatedAt: now,
      };
      saveRecipe(saved);
      draft.clear();
      review?.clearSource();
      toast.success(review ? "Recipe saved." : current ? "Recipe updated." : "Recipe created.");
      navigate(`/view/${saved.id}`, { state: { library }, replace: true });
    } catch (error) {
      toast.error((error as Error)?.name === "QuotaExceededError" ? "Storage is full. Free up some space and try saving again."
        : error instanceof Error ? error.message : "Could not update recipe storage.");
    }
  }

  useKeyboardShortcuts([{ key: "s", ctrl: true, handler: () => { if (!dialog) save(); } }]);

  return (
    <>
      <AppHeader title={title} sticky>
        {draft.changed && <span className="mr-3 hidden text-xs text-muted-foreground md:block">{draft.failed ? "Draft not backed up" : "Draft saved in this tab"}</span>}
        <Button className="max-[380px]:px-2" variant="ghost" onClick={() => draft.changed ? setDialog("discard") : discard()}>Cancel</Button>
        <Button className="ml-1 max-[380px]:px-3 max-[340px]:[&_svg]:hidden" title="Save recipe (Ctrl or ⌘ + S)" onClick={() => save()}><Check /> Save recipe</Button>
      </AppHeader>
      <main id="main" tabIndex={-1} className="page sm:pt-8" onClick={revealField}>
        {review ? (
          <button className="inline-link mb-4 min-h-8" onClick={review.changeSource}><ArrowLeft size={16} /> Back to source</button>
        ) : (
          <Link className="mb-3 inline-flex min-h-8 items-center gap-2 text-sm font-medium text-muted-foreground hover:text-primary" to={back} state={{ library }}>
            <ArrowLeft size={16} /> {back === library ? "My recipes" : "Back to recipe"}
          </Link>
        )}
        <div className="mb-6 flex flex-wrap items-baseline gap-x-4 gap-y-1">
          <h1>{title}</h1>
          {review && <p className="text-sm text-muted-foreground">Source: {review.source}</p>}
        </div>
        {!!review?.warnings.length && (
          <div className="mb-5 space-y-1 rounded-md bg-secondary px-4 py-3 text-sm text-secondary-foreground">
            {review.warnings.map(warning => <p key={warning}>{warning}</p>)}
          </div>
        )}
        {(draft.restored || draft.failed) && <p className="mb-4 text-sm text-muted-foreground" role="status">
          {draft.failed ? "Draft recovery is unavailable. Save before leaving this page." : "Restored your unsaved changes from this tab."}
        </p>}
        <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,0.82fr)_minmax(0,1.18fr)] lg:gap-7">
          <section aria-labelledby="details-heading" className="panel space-y-5">
            <div className="section-head">
              <h2 id="details-heading">Recipe details</h2>
              <RecipeImage recipe={{ ...fields, bakeLog: recipe?.bakeLog ?? [] }} editing onChange={cover => update({ cover })} />
            </div>
            <label className="field">Recipe name
              <Input id="name" required aria-invalid={problem?.field === "name"} aria-describedby={problem?.field === "name" ? "name-error" : undefined} placeholder="e.g. Weekend sourdough" value={fields.name}
                onChange={event => update({ name: event.target.value })} />
            </label>
            {problem?.field === "name" && <p role="alert" id="name-error" className="!mt-1 text-sm text-destructive">{problem.message}</p>}
            <label className="field">Description
              <Textarea rows={2} placeholder="What makes this bread special?" value={fields.description} onChange={event => update({ description: event.target.value })} />
            </label>
            <Tags tags={fields.tags} onChange={tags => update({ tags })} custom={draft.value.pendingTag}
              setCustom={pendingTag => draft.setValue(current => ({ ...current, pendingTag }))} />
            <label className="field">Notes
              <Textarea rows={4} placeholder="Fermentation cues, equipment or serving tips…" value={fields.notes} onChange={event => update({ notes: event.target.value })} />
            </label>
            <p className="!mt-1.5 text-xs text-muted-foreground">Markdown supported.</p>
          </section>
          <div className="min-w-0 space-y-5 lg:space-y-7">
            <IngredientEditor ingredients={fields.ingredients} problem={problem} onChange={ingredients => update({ ingredients })} />
            <StepsEditor steps={fields.steps} problem={problem} onChange={steps => update({ steps })} />
          </div>
        </div>
      </main>
      <AlertDialog open={dialog !== null} onOpenChange={open => { if (!open) setDialog(null); }}>
        <AlertDialogContent className="max-w-md">
          <AlertDialogHeader>
            <AlertDialogTitle>{dialog === "discard" ? "Discard your changes?" : "Recipe changed in another tab"}</AlertDialogTitle>
            <AlertDialogDescription>
              {dialog === "discard" ? "Your unsaved changes will be lost." : "The original was edited or deleted. Save your changes as a new recipe to keep both versions."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep editing</AlertDialogCancel>
            {dialog === "discard"
              ? <AlertDialogAction className="bg-destructive text-destructive-foreground hover:bg-destructive/90" onClick={discard}>Discard</AlertDialogAction>
              : <AlertDialogAction onClick={() => save(true)}>Save a copy</AlertDialogAction>}
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
