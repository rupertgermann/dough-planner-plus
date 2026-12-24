import { useRef, useState } from "react";
import { Plus, Star, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { z } from "zod";
import { useSessionDraft } from "@/hooks/use-session-draft";
import { BakePhotos, PhotoList } from "./BakePhotos";
import { Button } from "./ui/button";
import { Textarea } from "./ui/textarea";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "./ui/alert-dialog";
import { generateId, getRecipe, saveRecipe } from "@/lib/storage";
import type { BakeLogEntry, Recipe } from "@/types/recipe";
import { cn } from "@/lib/utils";

const crustOptions = ["Pale", "Light golden", "Golden", "Deep golden", "Dark / caramelised"];
const stars = [1, 2, 3, 4, 5];

function Rating({ label, value, onChange, description }: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  description?: string;
}) {
  return (
    <fieldset className="min-w-0">
      <legend className="text-sm font-medium">{label}</legend>
      <div className="-ml-1.5 flex">
        {stars.map(star => (
          <label key={star} className="grid size-9 cursor-pointer place-items-center">
            <input type="radio" name={label} value={star} checked={value === star} onChange={() => onChange(star)}
              aria-label={`${star} out of 5`} className="peer sr-only" />
            <Star size={23} className={cn("rounded-sm text-muted-foreground hover:text-primary peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ring",
              star <= value && "fill-current text-primary")} />
          </label>
        ))}
      </div>
      {description && <span className="text-xs text-muted-foreground">{description}</span>}
    </fieldset>
  );
}

const entryFields = z.object({
  rating: z.number(), notes: z.string(), changes: z.string(), crumb: z.number(), spring: z.number(),
  crust: z.string(), photos: z.array(z.string()),
});
const emptyEntry = { rating: 4, notes: "", changes: "", crumb: 3, spring: 3, crust: "", photos: [] as string[] };

function BakeForm({ recipeId, onSave, onCancel }: {
  recipeId: string;
  onSave: (entry: BakeLogEntry) => boolean;
  onCancel: () => void;
}) {
  const draft = useSessionDraft("bread-planner-log-draft:" + recipeId, emptyEntry, entryFields);
  const { rating, notes, changes, crumb, spring, crust, photos } = draft.value;
  function update(change: Partial<typeof emptyEntry>) {
    draft.setValue(current => ({ ...current, ...change }));
  }
  const [busy, setBusy] = useState(false);
  const [invalid, setInvalid] = useState(false);
  const noteField = useRef<HTMLTextAreaElement>(null);

  function save() {
    if (!notes.trim()) {
      setInvalid(true);
      noteField.current?.focus();
      return;
    }
    const saved = onSave({
      id: generateId(), date: new Date().toISOString(), rating, notes: notes.trim(), changes: changes.trim(),
      crumbRating: crumb, ovenSpring: spring, crustColor: crust || undefined, photos: photos.length ? photos : undefined,
    });
    if (saved) draft.clear();
  }

  return (
    <div className="mt-4 space-y-5 border-t pt-5 print:hidden">
      {(draft.failed || draft.restored) && <p role="status" className="text-sm text-muted-foreground">
        {draft.failed ? "This draft couldn’t be stored in this tab. Save before leaving." : "Restored your unsaved bake entry."}
      </p>}
      <div className="grid gap-5 md:grid-cols-2">
        <label className="field">Notes
          <Textarea ref={noteField} autoFocus required aria-invalid={invalid} value={notes} onChange={event => {
            update({ notes: event.target.value });
            setInvalid(false);
          }} rows={3} placeholder="How did this bake go? Flavor, texture, aroma…" />
          {invalid && <span role="alert" className="text-destructive">Please add some notes about your bake</span>}
        </label>
        <label className="field">What I’d change next time
          <Textarea value={changes} onChange={event => update({ changes: event.target.value })} rows={3} placeholder="Less hydration, longer bulk, etc." />
        </label>
      </div>
      <div className="flex flex-wrap gap-x-10 gap-y-3">
        <Rating label="Overall rating" value={rating} onChange={rating => update({ rating })} />
        <Rating label="Crumb" value={crumb} onChange={crumb => update({ crumb })} description={crumb <= 2 ? "Dense / tight" : crumb === 3 ? "Decent" : "Open & airy"} />
        <Rating label="Oven spring" value={spring} onChange={spring => update({ spring })} description={spring <= 2 ? "Flat" : spring === 3 ? "Moderate" : "Great rise"} />
      </div>
      <fieldset>
        <legend className="mb-2 text-sm font-medium">Crust color</legend>
        <div className="flex flex-wrap gap-2">
          {crustOptions.map(option => (
            <button key={option} className="chip" aria-pressed={crust === option} onClick={() => update({ crust: crust === option ? "" : option })}>{option}</button>
          ))}
        </div>
      </fieldset>
      <BakePhotos photos={photos} setPhotos={next => draft.setValue(current => ({
        ...current, photos: typeof next === "function" ? next(current.photos) : next,
      }))} busy={busy} setBusy={setBusy} />
      <div className="flex justify-end gap-2">
        <Button variant="ghost" onClick={() => { draft.clear(); onCancel(); }}>Cancel</Button>
        <Button disabled={busy} onClick={save}>Save entry</Button>
      </div>
    </div>
  );
}

export function BakeLog({ recipe, onUpdated }: { recipe: Recipe; onUpdated: (recipe: Recipe) => void }) {
  const [adding, setAdding] = useState(false);
  const [printed, setPrinted] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  function close() {
    setAdding(false);
    requestAnimationFrame(() => trigger.current?.focus({ preventScroll: true }));
  }
  function changeLog(change: (entries: BakeLogEntry[]) => BakeLogEntry[], message: string) {
    try {
      const current = getRecipe(recipe.id);
      if (!current) throw new Error("This recipe was deleted. Your changes couldn’t be saved.");
      const updated = { ...current, bakeLog: change(current.bakeLog) };
      saveRecipe(updated);
      onUpdated(updated);
      toast.success(message);
      return true;
    } catch (error) {
      toast.error((error as Error)?.name === "QuotaExceededError" ? "Storage full — try removing old photos or entries"
        : error instanceof Error ? error.message : "Could not update recipe storage.");
      return false;
    }
  }

  return (
    <section className={cn("panel", !printed && "print:hidden")} aria-labelledby="log-heading">
      <div className="section-head">
        <h2 id="log-heading">Bake log</h2>
        <div className="flex flex-wrap items-center gap-x-4 print:hidden">
          {recipe.bakeLog.length > 0 && (
            <label className="flex min-h-10 cursor-pointer items-center gap-2 text-sm text-muted-foreground">
              <input type="checkbox" className="size-4 accent-primary" checked={printed} onChange={event => setPrinted(event.target.checked)} />
              Print with recipe
            </label>
          )}
          {!adding && <Button ref={trigger} variant="outline" onClick={() => setAdding(true)}><Plus /> Log a bake</Button>}
        </div>
      </div>
      {adding && <BakeForm recipeId={recipe.id} onCancel={close} onSave={entry => {
        const saved = changeLog(entries => [entry, ...entries], "Bake logged.");
        if (saved) close();
        return saved;
      }} />}
      {!recipe.bakeLog.length && !adding && <p className="mt-2 text-sm text-muted-foreground">Record how the bread turned out and what you’d change next time.</p>}
      {recipe.bakeLog.map(entry => (
        <article className="mt-4 space-y-2 border-t pt-3" key={entry.id}>
          <div className="flex items-center gap-3">
            <time className="text-sm font-medium" dateTime={entry.date}>
              {new Date(entry.date).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" })}
            </time>
            <span className="flex gap-0.5 text-primary" role="img" aria-label={`${entry.rating} out of 5`}>
              {stars.map(star => <Star key={star} size={15} fill={star <= entry.rating ? "currentColor" : "none"} />)}
            </span>
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button variant="ghost" size="icon" aria-label="Delete bake entry" title="Delete bake entry" className="ml-auto text-muted-foreground hover:text-destructive">
                  <Trash2 />
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent className="max-w-sm">
                <AlertDialogHeader>
                  <AlertDialogTitle>Delete this log entry?</AlertDialogTitle>
                  <AlertDialogDescription>This cannot be undone.</AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancel</AlertDialogCancel>
                  <AlertDialogAction className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                    onClick={() => {
                      if (changeLog(entries => entries.filter(item => item.id !== entry.id), "Entry removed")) {
                        requestAnimationFrame(() => trigger.current?.focus());
                      }
                    }}>Delete</AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </div>
          <p className="whitespace-pre-line">{entry.notes}</p>
          {entry.changes && <p className="whitespace-pre-line text-sm text-muted-foreground">Next time: {entry.changes}</p>}
          <div className="flex flex-wrap gap-x-3 gap-y-1 text-[13px] text-muted-foreground">
            {!!entry.crumbRating && <span>Crumb {entry.crumbRating}/5</span>}
            {!!entry.ovenSpring && <span>Spring {entry.ovenSpring}/5</span>}
            {entry.crustColor && <span>Crust: {entry.crustColor}</span>}
          </div>
          {!!entry.photos?.length && <PhotoList photos={entry.photos} />}
        </article>
      ))}
    </section>
  );
}
