import { lazy, Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import {
  ArrowRight, ArrowUpDown, BookOpen, ChevronDown, ChevronLeft, ChevronRight, Clock3, GitFork,
  ListOrdered, Plus, Search, SearchX, Upload, Wheat, X,
} from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { AppHeader } from "@/components/AppHeader";
import { BreadArt } from "@/components/BreadArt";
import { ExportImportDialog } from "@/components/ExportImportDialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { RecipeMenu } from "@/components/RecipeMenu";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useKeyboardShortcuts } from "@/hooks/use-keyboard-shortcuts";
import { useRecipes } from "@/hooks/use-recipes";
import { familyTree, versionNumber } from "@/lib/lineage";
import { countLabel, formatDuration, libraryRecipes, totalMinutes } from "@/lib/recipe";
import type { Recipe } from "@/types/recipe";

const ExampleRecipes = lazy(() => import("@/components/ExampleRecipes"));
const SHOW_EXAMPLES = import.meta.env.VITE_HIDE_DEMO_BUTTON !== "true";
const PAGE_SIZE = 15;

// Keep only the most recent list position while a recipe is open.
let lastVisit: { path: string; top: number; focus?: string };
const sorts = [["name", "Name"], ["duration", "Duration"], ["created", "Newest first"], ["updated", "Last updated"], ["family", "Family"]] as const;

function TagFilter({ tags, selected, onSelect }: {
  tags: string[];
  selected: string | null;
  onSelect: (tag: string | null) => void;
}) {
  if (!tags.length) return null;
  const visible = tags.length > 8 ? tags.slice(0, 4) : tags;
  if (selected && tags.includes(selected) && !visible.includes(selected)) visible[3] = selected;
  const rest = tags.filter(tag => !visible.includes(tag));

  return (
    <div role="group" aria-label="Filter by tag" className="order-last flex w-full min-w-0 flex-wrap gap-1.5 max-[380px]:gap-x-1 max-[380px]:[&_.chip]:px-1.5 sm:gap-2 lg:order-none lg:w-auto lg:flex-[1.5]">
      <button className="chip" aria-pressed={!selected} onClick={() => onSelect(null)}>All</button>
      {visible.map(tag => (
        <button key={tag} className="chip max-w-full" aria-pressed={selected === tag}
          onClick={() => onSelect(selected === tag ? null : tag)}>{tag}</button>
      ))}
      {!!rest.length && (
        <DropdownMenu modal={false}>
          <DropdownMenuTrigger asChild>
            <button className="chip" aria-label="More tags">More <ChevronDown size={14} /></button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="max-h-[min(55dvh,var(--radix-dropdown-menu-content-available-height))] max-w-[80vw] overflow-y-auto">
            {rest.map(tag => <DropdownMenuItem key={tag} className="min-h-10" onSelect={() => onSelect(tag)}>{tag}</DropdownMenuItem>)}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </div>
  );
}

function variantVersion(recipe: Recipe, recipes: Recipe[]) {
  const branch = recipe.parentId && familyTree(recipes, recipe.id).find(item => item.recipe.id === recipe.id);
  return branch ? versionNumber(branch) : undefined;
}

function RecipeCard({ recipe, version, library, onDeleted }: { recipe: Recipe; version?: number; library: string; onDeleted: () => void }) {
  const duration = totalMinutes(recipe);
  return (
    <article className="soft-shadow group relative flex min-w-0 flex-col overflow-hidden rounded-lg border bg-card transition-colors hover:border-foreground/30">
      <div className="relative flex flex-1 flex-col">
        <BreadArt recipe={recipe} className="aspect-video w-full" />
        <div className="flex flex-1 flex-col p-4 pb-3 sm:px-6 sm:pb-4 sm:pt-6">
          {recipe.tags.length > 0 && (
            <div className="mb-1.5 flex flex-wrap sm:mb-2.5 items-center gap-1.5">
              {recipe.tags.slice(0, 3).map((tag) => (
                <span key={tag} className="rounded-full bg-secondary px-2.5 py-1 text-xs font-medium leading-tight text-secondary-foreground">{tag}</span>
              ))}
              {recipe.tags.length > 3 && <span className="text-xs text-muted-foreground">+{recipe.tags.length - 3}</span>}
            </div>
          )}
          <h2 className="line-clamp-2 pt-1 text-[1.7rem] leading-[1.15] transition-colors group-hover:text-primary">
            <Link id={`open-${recipe.id}`} to={`/view/${recipe.id}`} state={{ library }} className="after:absolute after:inset-0 after:rounded-t-lg focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-ring">
              {recipe.name}
            </Link>
          </h2>
          {recipe.description && <p className="mt-1 line-clamp-2 text-sm leading-[1.55] text-muted-foreground">{recipe.description}</p>}
          <div className="mt-auto flex flex-wrap items-center gap-x-4 gap-y-1 pt-3 text-[13px] sm:pt-5 text-muted-foreground">
            <span className="inline-flex items-center gap-1.5"><Wheat size={15} />{countLabel(recipe.ingredients.length, "ingredient")}</span>
            <span className="inline-flex items-center gap-1.5"><ListOrdered size={16} />{countLabel(recipe.steps.length, "step")}</span>
            {version && <span className="inline-flex items-center gap-1.5"><GitFork size={15} /><span><span className="sr-only">Variant </span>v{version}</span></span>}
          </div>
        </div>
      </div>
      <RecipeMenu recipe={recipe} library={library} onDeleted={onDeleted} className="absolute right-3 top-3 size-9 bg-card/85 hover:bg-card data-[state=open]:bg-card" />
      <div className="mx-4 flex flex-wrap items-center justify-between gap-2 border-t py-1.5 sm:mx-6 sm:py-2.5">
        <span className="flex items-center gap-2 text-sm font-medium tabular-nums">
          <Clock3 size={16} className="text-muted-foreground" />
          {duration ? formatDuration(duration) : "Untimed"}
        </span>
        {recipe.steps.length > 0 ? (
          <Link id={`plan-${recipe.id}`} className="inline-link min-h-10" to={`/timetable/${recipe.id}#schedule`} state={{ library }} aria-label={`Plan bake for ${recipe.name}`}>
            Plan bake <ArrowRight size={16} />
          </Link>
        ) : (
          <Link className="inline-link min-h-10" to={`/recipe/${recipe.id}#step-0-name`} state={{ library, fromLibrary: true }}>
            <Plus size={16} /> Add steps
          </Link>
        )}
      </div>
    </article>
  );
}

export default function Index() {
  const { recipes, refresh: reload } = useRecipes();
  const [examplesOpen, setExamplesOpen] = useState(false);
  const [params, setParams] = useSearchParams();
  const { search: queryString } = useLocation();
  const library = "/" + queryString;
  const searchField = useRef<HTMLInputElement>(null);
  const search = params.get("q") || "";
  const [sortBy, sortLabel] = sorts.find(([key]) => key === params.get("sort")) ?? sorts[0];
  const tag = params.get("tag");
  const tags = useMemo(() => Array.from(new Set(recipes.flatMap(recipe => recipe.tags))).sort((a, b) => a.localeCompare(b, undefined, { numeric: true })), [recipes]);

  useLayoutEffect(() => {
    if (lastVisit?.path === library) {
      document.documentElement.scrollTop = lastVisit.top;
      if (lastVisit.focus) document.getElementById(lastVisit.focus)?.focus({ preventScroll: true });
    }
    return () => {
      lastVisit = { path: library, top: document.documentElement.scrollTop, focus: document.activeElement?.id };
    };
  }, [library]);

  const shortcuts = useMemo(() => [{ key: "/", handler: () => searchField.current?.focus() }], []);
  useKeyboardShortcuts(shortcuts);
  const filtered = useMemo(() => libraryRecipes(recipes, params), [recipes, params]);
  const pages = Math.ceil(filtered.length / PAGE_SIZE);
  const page = Math.max(1, Math.min(pages, Math.floor(Number(params.get("page"))) || 1));
  const visible = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  useEffect(() => {
    const currentPage = params.get("page");
    if (currentPage === null || (page > 1 && currentPage === String(page))) return;
    const next = new URLSearchParams(params);
    if (page === 1) next.delete("page");
    else next.set("page", String(page));
    setParams(next, { replace: true, preventScrollReset: true });
  }, [page, params, setParams]);

  function filter(changes: Record<string, string | null>) {
    const next = new URLSearchParams(params);
    next.delete("page");
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    setParams(next, { replace: true, preventScrollReset: true });
  }
  function changePage(next: number) {
    filter({ page: next > 1 ? String(next) : null });
    document.getElementById("main")?.focus();
    document.documentElement.scrollTop = 0;
  }
  function refresh() {
    const next = reload();
    if (!next.length || (tag && !next.some(recipe => recipe.tags.includes(tag)))) {
      filter({ tag: null, q: null });
    }
  }

  function showAllRecipes() {
    setExamplesOpen(false);
    reload();
    filter({ tag: null, q: null });
    requestAnimationFrame(() => document.getElementById("main")?.focus());
  }

  const examples = SHOW_EXAMPLES && (
    <Dialog open={examplesOpen} onOpenChange={setExamplesOpen}>
      <DialogTrigger asChild>
        <Button variant={recipes.length ? "ghost" : "outline"} size="sm" title="Browse example recipes" aria-label="Add examples"
          className={recipes.length ? "h-10 w-10 p-0 text-muted-foreground sm:w-auto sm:px-3" : "mt-2 h-11"}>
          <BookOpen /><span className={recipes.length ? "hidden sm:inline" : undefined}>Add examples</span>
        </Button>
      </DialogTrigger>
      <DialogContent className="grid-rows-[auto_minmax(0,1fr)_auto] overflow-hidden p-4 sm:p-6 [@media(max-height:28rem)]:grid-rows-[repeat(3,max-content)] [@media(max-height:28rem)]:overflow-y-auto">
        <DialogHeader className="pr-7 text-left">
          <DialogTitle>Example recipes</DialogTitle>
          <DialogDescription>Pick a recipe to add. Recipes you already have are skipped.</DialogDescription>
        </DialogHeader>
        <Suspense fallback={<p role="status">Loading examples…</p>}>
          <ExampleRecipes recipes={recipes} onAdded={showAllRecipes} />
        </Suspense>
      </DialogContent>
    </Dialog>
  );

  return (
    <>
      <AppHeader>
        {recipes.length > 0 && examples}
        <ExportImportDialog onImported={showAllRecipes} />
      </AppHeader>
      <main id="main" tabIndex={-1} className="page sm:pt-12">
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-4">
          <h1 className="flex items-center gap-3 pt-1">
            My recipes
            <span role="status" className="mb-1.5 inline-flex h-8 min-w-8 items-center justify-center rounded-full bg-secondary px-2.5 font-sans text-sm font-semibold tracking-normal text-muted-foreground">
              {filtered.length}<span className="sr-only"> {filtered.length === 1 ? "recipe" : "recipes"}</span>
            </span>
          </h1>
          <div className="flex w-full flex-wrap gap-2.5 sm:w-auto max-[360px]:[&_a]:px-2.5">
            <Button asChild variant="outline" className="flex-1 sm:flex-auto"><Link to="/import" state={{ library }}><Upload /> Import</Link></Button>
            <Button asChild className="flex-1 sm:flex-auto"><Link to="/recipe/new" state={{ library }}><Plus /> New recipe</Link></Button>
          </div>
        </div>
        {recipes.length > 0 && (
          <div className="mb-5 mt-4 flex flex-wrap items-center gap-3 sm:mb-8 sm:mt-8 lg:gap-5">
            <div className="relative min-w-0 flex-1 lg:max-w-[320px]">
              <Search size={18} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <Input ref={searchField} aria-label="Search recipes" aria-keyshortcuts="/" placeholder="Search recipes…" value={search}
                onChange={(event) => filter({ q: event.target.value })}
                onKeyDown={(event) => { if (event.key === "Escape") filter({ q: null }); }}
                className="pl-10 pr-10 max-sm:placeholder-shown:pr-2" />
              {search ? (
                <Button aria-label="Clear search" variant="ghost" size="icon" className="absolute right-1 top-1 size-9" onClick={() => {
                  filter({ q: null });
                  searchField.current?.focus();
                }}><X /></Button>
              ) : <kbd aria-hidden className="absolute right-3 top-2.5 hidden rounded border px-1.5 text-sm text-muted-foreground md:block">/</kbd>}
            </div>
            <TagFilter tags={tags} selected={tag} onSelect={tag => filter({ tag })} />
            <label data-sorted={sortBy !== "name"} className="relative ml-auto flex h-11 min-w-11 items-center justify-center gap-2 rounded-md px-2 text-sm font-medium hover:bg-secondary focus-within:ring-2 focus-within:ring-ring max-sm:data-[sorted=true]:bg-accent max-sm:data-[sorted=true]:text-accent-foreground">
              <ArrowUpDown size={16} />
              <span className="hidden sm:inline">{sortLabel}</span>
              <ChevronDown size={16} className="text-muted-foreground max-[360px]:hidden" />
              <select aria-label="Sort recipes" className="absolute inset-0 w-full cursor-pointer opacity-0" value={sortBy}
                onChange={event => filter({ sort: event.target.value === "name" ? null : event.target.value })}>
                {sorts.map(([key, label]) => <option key={key} value={key}>{label}</option>)}
              </select>
            </label>
          </div>
        )}
        {filtered.length ? (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 lg:gap-6">
            {visible.map((recipe, index) => (
              <RecipeCard key={recipe.id} recipe={recipe} version={variantVersion(recipe, recipes)} library={library} onDeleted={() => {
                refresh();
                const adjacent = visible[index + 1] ?? visible[index - 1];
                requestAnimationFrame(() => {
                  const link = adjacent && document.getElementById(`open-${adjacent.id}`);
                  (link || searchField.current || document.getElementById("main"))?.focus();
                });
              }} />
            ))}
          </div>
        ) : (
          <div className="mt-8 flex flex-col items-center gap-3 rounded-lg border border-dashed py-12 text-center sm:py-20">
            {recipes.length > 0 ? <>
              <SearchX className="mb-2 size-9 text-muted-foreground" />
              <h2>No matches</h2>
              <p className="text-muted-foreground">Try a different search or filter.</p>
              <Button variant="outline" className="mt-2" onClick={() => {
                filter({ tag: null, q: null });
                searchField.current?.focus();
              }}>Clear filters</Button>
            </> : <>
              <BreadArt recipe={{ name: "Rolls", tags: [] }} className="h-28 w-44 !bg-transparent" />
              <h2>No recipes yet</h2>
              <p className="max-w-sm px-4 text-muted-foreground">Add a bread recipe or import one to plan your first bake.</p>
              {examples}
            </>}
          </div>
        )}
        {pages > 1 && (
          <nav aria-label="Recipe pages" className="mt-8 flex items-center justify-center gap-1 max-sm:[&_button]:w-[12%]">
            <Button variant="ghost" size="icon" disabled={page === 1} aria-label="Previous page" onClick={() => changePage(page - 1)}><ChevronLeft /></Button>
            {Array.from({ length: Math.min(5, pages) }, (_, index) => Math.max(1, Math.min(page - 2, pages - 4)) + index).map(p => (
              <Button key={p} variant={p === page ? "default" : "ghost"} size="icon" aria-current={p === page ? "page" : undefined} onClick={() => changePage(p)}>{p}</Button>
            ))}
            <Button variant="ghost" size="icon" disabled={page === pages} aria-label="Next page" onClick={() => changePage(page + 1)}><ChevronRight /></Button>
          </nav>
        )}
      </main>
    </>
  );
}
