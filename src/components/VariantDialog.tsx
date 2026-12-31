import { useState, type RefObject } from "react";
import { GitFork } from "lucide-react";
import { useCreateVariant } from "@/hooks/use-create-variant";
import { nextVariantName } from "@/lib/lineage";
import { getRecipes } from "@/lib/storage";
import type { Recipe } from "@/types/recipe";
import { Button } from "./ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "./ui/dialog";
import { Input } from "./ui/input";

function VariantForm({ recipe, onCancel }: { recipe: Recipe; onCancel: () => void }) {
  const [name, setName] = useState(() => nextVariantName(recipe, getRecipes()));
  const [note, setNote] = useState("");
  const create = useCreateVariant();
  return (
    <form className="space-y-4" onSubmit={event => {
      event.preventDefault();
      create(recipe.id, name.trim(), note.trim());
    }}>
      <label className="field">What are you changing and why?
        <Input autoFocus required value={note} onChange={event => setNote(event.target.value)} placeholder="+5% hydration for a more open crumb" />
      </label>
      <label className="field">Name
        <Input required value={name} onChange={event => setName(event.target.value)} />
      </label>
      <DialogFooter className="gap-2 sm:space-x-0">
        <Button type="button" variant="ghost" onClick={onCancel}>Cancel</Button>
        <Button type="submit" disabled={!name.trim() || !note.trim()}><GitFork /> Create and edit</Button>
      </DialogFooter>
    </form>
  );
}

/** Asks what a variant changes, saves it with a link to the recipe and opens the editor. */
export function VariantDialog({ recipe, open, onOpenChange, trigger }: {
  recipe: Recipe;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  trigger: RefObject<HTMLButtonElement>;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md" onCloseAutoFocus={event => {
        event.preventDefault();
        trigger.current?.focus();
      }}>
        <DialogHeader className="pr-7 text-left">
          <DialogTitle>Create a variant</DialogTitle>
          <DialogDescription>“{recipe.name}” stays as it is. The variant gets its own bake log so you can compare results.</DialogDescription>
        </DialogHeader>
        <VariantForm recipe={recipe} onCancel={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}
