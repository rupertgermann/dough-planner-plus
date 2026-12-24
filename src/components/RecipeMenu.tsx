import { useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Copy, Ellipsis, GitFork, Pencil, Printer, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { deleteRecipe, duplicateRecipe } from "@/lib/storage";
import type { Recipe } from "@/types/recipe";
import { cn } from "@/lib/utils";
import { VariantDialog } from "./VariantDialog";

export function RecipeMenu({ recipe, library, onDeleted, className }: {
  recipe: Recipe;
  library: string;
  onDeleted?: () => void;
  className?: string;
}) {
  const [confirm, setConfirm] = useState(false);
  const [varying, setVarying] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const navigate = useNavigate();

  function duplicate() {
    try {
      const copy = duplicateRecipe(recipe.id);
      if (!copy) throw new Error("This recipe is no longer in your library.");
      toast.success(`Duplicated as "${copy.name}"`);
      navigate(`/recipe/${copy.id}`, { state: { library } });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not duplicate recipe.");
    }
  }

  function remove() {
    try {
      deleteRecipe(recipe.id);
      toast.success("Recipe deleted");
      if (onDeleted) onDeleted();
      else navigate(library, { replace: true });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not update recipe storage.");
    }
  }

  return (
    <>
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger asChild>
          <Button ref={trigger} aria-label={`Actions for ${recipe.name}`} variant="ghost" size="icon" className={cn("rounded-full", className)}><Ellipsis /></Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-44" onCloseAutoFocus={(event) => { if (confirm || varying) event.preventDefault(); }}>
          {onDeleted && (
            <DropdownMenuItem asChild>
              <Link to={`/recipe/${recipe.id}`} state={{ library, fromLibrary: true }}><Pencil />Edit recipe</Link>
            </DropdownMenuItem>
          )}
          {!onDeleted && <DropdownMenuItem className="sm:hidden" onSelect={() => window.print()}><Printer /> Print</DropdownMenuItem>}
          <DropdownMenuItem onSelect={() => setVarying(true)}><GitFork /> Create variant</DropdownMenuItem>
          <DropdownMenuItem onSelect={duplicate}><Copy /> Duplicate</DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem className="text-destructive focus:bg-destructive/10 focus:text-destructive" onSelect={() => setConfirm(true)}>
            <Trash2 /> Delete
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <VariantDialog recipe={recipe} open={varying} onOpenChange={setVarying} trigger={trigger} />
      <AlertDialog open={confirm} onOpenChange={setConfirm}>
        <AlertDialogContent className="max-w-md" onCloseAutoFocus={(event) => {
          event.preventDefault();
          trigger.current?.focus();
        }}>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete "{recipe.name}"?</AlertDialogTitle>
            <AlertDialogDescription>
              This recipe, its bake log and photos will be permanently removed from this device.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={remove} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
