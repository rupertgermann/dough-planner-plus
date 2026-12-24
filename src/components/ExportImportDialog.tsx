import { useEffect, useRef, useState } from "react";
import { Download, Upload, HardDriveDownload } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogTrigger } from "@/components/ui/dialog";
import { downloadJSON } from "@/lib/download";
import { countLabel } from "@/lib/recipe";
import { exportRecipesJSON, importRecipesFromJSON, RecipeStorageError } from "@/lib/storage";

export function ExportImportDialog({ onImported }: { onImported: () => void }) {
  const [open, setOpen] = useState(false);
  const [reading, setReading] = useState(false);
  const [error, setError] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const reader = useRef<FileReader>();
  useEffect(() => () => reader.current?.abort(), []);

  function changeOpen(next: boolean) {
    if (!next) reader.current?.abort();
    setOpen(next);
    setError("");
    setReading(false);
  }

  function exportFile() {
    try {
      downloadJSON(exportRecipesJSON(), "bread-planner-recipes");
      toast.success("Recipes exported.");
      setOpen(false);
    } catch (error) {
      setError(error instanceof Error ? error.message : "Recipes could not be exported.");
    }
  }

  function importFile(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    event.target.value = "";
    setError("");
    setReading(true);
    const task = new FileReader();
    reader.current = task;
    task.onerror = () => {
      setReading(false);
      setError("Couldn’t read this file. Choose a readable JSON backup.");
    };
    task.onload = () => {
      setReading(false);
      try {
        const { added, skipped } = importRecipesFromJSON(String(task.result));
        if (!added) {
          setError(skipped ? "Nothing added. All recipes were duplicates or missing required information." : "This backup is empty.");
          return;
        }
        toast.success(`Imported ${countLabel(added, "recipe")}${skipped ? ` (${skipped} skipped)` : ""}`);
        onImported();
        setOpen(false);
      } catch (error) {
        setError(error instanceof RecipeStorageError ? error.message
          : error instanceof DOMException ? "Couldn’t save this backup. Check your browser’s storage access and available space."
          : "Choose a valid JSON backup exported from Dough Planner Plus.");
      }
    };
    task.readAsText(file);
  }

  return (
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogTrigger asChild>
        <Button variant="ghost" size="sm" className="h-10 w-10 p-0 text-muted-foreground sm:w-auto sm:px-3" aria-label="Backup" title="Backup and restore">
          <HardDriveDownload /><span className="hidden sm:inline">Backup</span>
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>Backup and restore</DialogTitle>
          <DialogDescription>Keep a copy of your recipes, bake logs and photos as a JSON file.</DialogDescription>
        </DialogHeader>
        <Button onClick={exportFile} disabled={reading}><Download /> Export all recipes</Button>
        <div className="space-y-3 border-t pt-4">
          <p className="text-sm text-muted-foreground">Restoring adds missing recipes and updates untouched starter recipes. Your edits and logs stay as they are.</p>
          <Button variant="outline" className="w-full" disabled={reading} onClick={() => fileRef.current?.click()}>
            <Upload /> {reading ? "Reading backup…" : "Import from JSON"}
          </Button>
          <input ref={fileRef} type="file" accept=".json,application/json" hidden onChange={importFile} aria-label="Backup file" />
        </div>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      </DialogContent>
    </Dialog>
  );
}
