import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, ArrowRight, ClipboardList, Link2, LoaderCircle, Sparkles } from "lucide-react";
import { z } from "zod";
import { useLibraryPath } from "@/hooks/use-library-path";
import { AppHeader } from "@/components/AppHeader";
import { BreadArt } from "@/components/BreadArt";
import { RecipeForm } from "@/components/RecipeForm";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useSessionDraft } from "@/hooks/use-session-draft";
import { RecipeImportRequestSchema, RecipeImportResponseSchema, type RecipeImportResponse } from "@/lib/import/import-schema";
import { createRecipeFromImportDraft } from "@/lib/import/normalize-import";
import { quickParseRecipeText } from "@/lib/import/quick-parse";

const sourceLabels = { ai: "AI", jsonld: "JSON-LD", "quick-parse": "Quick Parse" };
const example = `Simple flatbread

Ingredients
250 g bread flour
150 g water
5 g salt

Instructions
1. Mix into a soft dough – 5 min
2. Cover and rest – 30 min
3. Divide and roll out – 10 min
4. Cook in a hot pan – 8 min`;

const sourceSchema = z.object({
  mode: z.enum(["text", "url"]), text: z.string(), url: z.string(),
  result: RecipeImportResponseSchema.nullable(), reviewing: z.boolean(),
});
const blank = { mode: "text", text: "", url: "", result: null, reviewing: false } as const;

export default function ImportRecipe() {
  const library = useLibraryPath();
  const source = useSessionDraft<z.infer<typeof sourceSchema>>("bread-planner-import", blank, sourceSchema);
  const { mode, text, url, result, reviewing } = source.value;
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const controller = useRef<AbortController>();
  const input = useRef<HTMLTextAreaElement>(null);
  const address = useRef<HTMLInputElement>(null);
  const textMode = mode === "text";

  useEffect(() => () => controller.current?.abort(), []);
  useEffect(() => {
    document.documentElement.scrollTop = 0;
    document.getElementById("main")?.focus({ preventScroll: true });
  }, [reviewing]);

  function change(values: Partial<typeof source.value>) {
    setError("");
    source.setValue(current => ({ ...current, ...values }));
  }

  function preview(response: RecipeImportResponse) {
    if (result) {
      try { sessionStorage.removeItem("bread-planner-draft:import"); } catch { /* Session storage may be disabled. */ }
    }
    change({ result: response, reviewing: true });
  }

  async function parse(local: boolean) {
    const body = textMode ? { mode, text: text.trim() } : { mode, url: url.trim() };
    if (!RecipeImportRequestSchema.safeParse(body).success) {
      setError(textMode ? "Paste a recipe first." : url.trim() ? "Enter a full recipe page URL beginning with https:// or http://." : "Enter a recipe URL first.");
      (textMode ? input : address).current?.focus();
      return;
    }
    setError("");
    if (local) {
      try {
        const recipe = quickParseRecipeText(text);
        preview({ recipe, source: "quick-parse", warnings: recipe.warnings });
      } catch {
        setError("Quick Parse needs ingredients and steps. Add headings such as “Ingredients” and “Instructions”, or try importing with AI.");
      }
      return;
    }

    const request = new AbortController();
    controller.current = request;
    setPending(true);
    try {
      const response = await fetch("/api/recipe-import", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify(body), signal: request.signal,
      });
      const data = await response.json().catch(() => null);
      if (request.signal.aborted) return;
      if (!response.ok) {
        setError(typeof data?.error === "string" ? data.error : "Recipe import failed. Please try again.");
        return;
      }
      const parsed = RecipeImportResponseSchema.safeParse(data);
      if (parsed.success) preview(parsed.data);
      else setError("The import service returned an incomplete recipe. Try pasting the recipe and using Quick Parse.");
    } catch {
      if (!request.signal.aborted) setError("Couldn’t reach the import service. Check your connection or paste the recipe and use Quick Parse offline.");
    } finally {
      if (!request.signal.aborted) setPending(false);
    }
  }

  if (result && reviewing) {
    const recipe = createRecipeFromImportDraft(result.recipe);
    if (result.source === "quick-parse") {
      for (const step of recipe.steps) {
        if (step.instructions === step.name) {
          step.instructions = "";
          if (step.durationMinutes) {
            step.name = step.name.replace(/\s+[-–—]\s*\d+\s*(?:h|hrs?|hours?|mins?|minutes?)\.?$/i, "");
          }
        }
      }
    }
    return <RecipeForm recipe={recipe} review={{
      source: sourceLabels[result.source],
      warnings: [...new Set([...result.recipe.warnings, ...result.warnings])],
      changeSource: () => change({ reviewing: false }),
      clearSource: source.clear,
    }} />;
  }

  return (
    <>
      <AppHeader title="Import recipe" />
      <main id="main" tabIndex={-1} className="page max-w-[920px] sm:pt-8">
        <Link to={library} className="mb-4 inline-flex min-h-8 items-center gap-2 text-sm font-medium text-muted-foreground hover:text-primary">
          <ArrowLeft size={16} /> My recipes
        </Link>
        <div className="mb-7 flex items-center justify-between gap-6">
          <div>
            <h1>Import recipe</h1>
            <p className="mt-2 text-muted-foreground">Review the ingredients and timing before saving.</p>
          </div>
          <BreadArt recipe={{ name: "baguette", tags: [] }} className="hidden h-24 w-40 shrink-0 rounded-lg sm:grid" />
        </div>
        {result && <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-md bg-accent px-4 py-3 text-sm text-accent-foreground">
          <p>Importing again will replace your current draft.</p>
          <button className="inline-link min-h-9 disabled:opacity-50" disabled={pending} onClick={() => change({ reviewing: true })}>Resume review <ArrowRight size={16} /></button>
        </div>}
        <section className="panel space-y-5 max-[360px]:p-4">
          <div role="group" aria-label="Recipe source" className="flex rounded-md bg-muted p-1">
            <Button variant={textMode ? "outline" : "ghost"} onClick={() => change({ mode: "text" })} aria-pressed={textMode}
              disabled={pending} className="min-w-0 flex-1 border-transparent px-2 aria-pressed:shadow-sm max-[340px]:[&_svg]:hidden">
              <ClipboardList /> Paste text
            </Button>
            <Button variant={!textMode ? "outline" : "ghost"} onClick={() => change({ mode: "url" })} aria-pressed={!textMode}
              disabled={pending} className="min-w-0 flex-1 border-transparent px-2 aria-pressed:shadow-sm max-[340px]:[&_svg]:hidden">
              <Link2 /> Import URL
            </Button>
          </div>
          {textMode ? (
            <div className="space-y-2">
              <div className="flex min-h-9 items-center justify-between">
                <label htmlFor="source-text" className="font-medium">Recipe text</label>
                {!text && <button className="inline-link min-h-9" onClick={() => {
                  change({ text: example });
                  input.current?.focus();
                }}>Use example</button>}
              </div>
              <Textarea id="source-text" ref={input} placeholder={"Paste your recipe here, including ingredients and instructions…"} value={text} readOnly={pending}
                onChange={event => change({ text: event.target.value })} rows={12} className="leading-relaxed"
                aria-describedby={error ? "import-error" : "parse-help"} />
              <p className="text-sm leading-relaxed text-muted-foreground" id="parse-help">
                Quick Parse works offline with an ingredient list and numbered steps. AI import sends the text to OpenAI and handles less structured recipes.
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              <label htmlFor="recipe-url" className="font-medium">Recipe URL</label>
              <Input ref={address} id="recipe-url" type="url" inputMode="url" autoCapitalize="off" autoCorrect="off" spellCheck={false}
                placeholder="https://example.com/bread-recipe" value={url} aria-invalid={!!error && !RecipeImportRequestSchema.safeParse({ mode: "url", url: url.trim() }).success} readOnly={pending}
                onChange={event => change({ url: event.target.value })}
                onKeyDown={event => { if (event.key === "Enter" && !pending) parse(false); }}
                aria-describedby={error ? "import-error" : "url-help"} />
              <p id="url-help" className="text-sm leading-relaxed text-muted-foreground">Use a public recipe page. If it has no structured recipe, the page text may be sent to OpenAI.</p>
            </div>
          )}
          {error && <p className="rounded-md bg-destructive/10 p-3 text-sm text-destructive" role="alert" id="import-error">{error}</p>}
          <div className="flex flex-wrap items-center justify-end gap-2.5">
            {pending ? <>
              <p className="mr-auto flex items-center gap-2 text-sm text-muted-foreground" role="status">
                <LoaderCircle size={17} className="animate-spin" /> {textMode ? "Reading ingredients and steps…" : "Reading the recipe page…"}
              </p>
              <Button variant="outline" onClick={() => {
                controller.current?.abort();
                setPending(false);
              }}>Cancel</Button>
            </> : <>
              {textMode && <Button variant="outline" onClick={() => parse(false)} className="w-full sm:w-auto"><Sparkles /> Import with AI</Button>}
              <Button onClick={() => parse(textMode)} className="w-full sm:w-auto">
                {textMode ? "Quick Parse" : "Import from URL"} <ArrowRight />
              </Button>
            </>}
          </div>
        </section>
      </main>
    </>
  );
}
