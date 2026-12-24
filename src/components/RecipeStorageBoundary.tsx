import { Component, type ReactNode } from "react";
import { Download, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { downloadJSON } from "@/lib/download";
import { RecipeStorageError, STORAGE_KEY } from "@/lib/storage";
import { Button } from "@/components/ui/button";

function originalData() {
  try {
    return localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

export class RecipeStorageBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state: { error: Error | null } = { error: null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    const storage = error instanceof RecipeStorageError;
    const original = storage ? originalData() : null;
    return (
      <main id="main" className="m-auto w-full max-w-lg space-y-5 p-6 sm:p-8">
        <img src="/loaf.svg" alt="" width="50" height="42" />
        <h1 className="text-4xl">{storage ? "Recipes could not be loaded" : "This page couldn’t open"}</h1>
        <p role="alert" className="leading-relaxed text-muted-foreground">
          {storage ? error.message : "Check your connection and reload the app to try again."}
        </p>
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => storage ? this.setState({ error: null }) : window.location.reload()}>
            <RefreshCw /> {storage ? "Retry" : "Reload app"}
          </Button>
          {original !== null && <Button variant="outline" onClick={() => {
            try {
              downloadJSON(original, "bread-planner-recovery");
            } catch {
              toast.error("Couldn’t download the original data. Check your browser’s download settings.");
            }
          }}>
            <Download /> Download original data
          </Button>}
        </div>
      </main>
    );
  }
}
