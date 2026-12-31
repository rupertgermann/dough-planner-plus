import { lazy, Suspense } from "react";
import { BrowserRouter, Link, Routes, Route, useLocation } from "react-router-dom";
import { ThemeProvider } from "next-themes";
import { HardDrive, Heart } from "lucide-react";
import { RecipeStorageBoundary } from "@/components/RecipeStorageBoundary";
import { Toaster } from "@/components/ui/sonner";
import { BackgroundTimers } from "@/components/TimerTray";
import { InstallPWA } from "@/components/InstallPWA";
import Index from "./pages/Index";
import NotFound from "./pages/NotFound";

const RecipeEditor = lazy(() => import("./pages/RecipeEditor"));
const RecipeDetail = lazy(() => import("./pages/RecipeDetail"));
const CompareRecipes = lazy(() => import("./pages/CompareRecipes"));
const ImportRecipe = lazy(() => import("./pages/ImportRecipe"));

function Pages() {
  const { pathname, search, state } = useLocation();

  return (
    <>
      <Link to={{ search, hash: "#main" }} state={state} replace className="sr-only z-50 rounded-md bg-card focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:p-3">Skip to content</Link>
      {!/^\/(view|timetable)\//.test(pathname) && <BackgroundTimers />}
      <Suspense fallback={<main className="page"><p role="status" className="text-muted-foreground">Opening…</p></main>}>
        <Routes>
          <Route path="/" element={<Index />} />
          <Route path="/recipe/:id" element={<RecipeEditor key={pathname} />} />
          <Route path="/view/:id" element={<RecipeDetail />} />
          <Route path="/timetable/:id" element={<RecipeDetail scheduleFirst />} />
          <Route path="/compare/:before/:after" element={<CompareRecipes />} />
          <Route path="/import" element={<ImportRecipe />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </Suspense>
    </>
  );
}

const App = () => (
  <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
    <Toaster closeButton />
    <RecipeStorageBoundary>
      <BrowserRouter>
        <Pages />
      </BrowserRouter>
      <footer className="mt-auto border-t text-[13px] text-muted-foreground print:hidden">
        <div className="shell flex flex-wrap items-center justify-between gap-3 py-5">
          <span className="flex items-center gap-2"><HardDrive size={16} /> Recipes saved on this device</span>
          <InstallPWA />
          <div className="flex flex-wrap items-center gap-x-4">
            <span className="flex items-center gap-1.5"><Heart size={14} /> Support</span>
            <a href="https://patreon.com/rupertgermann" target="_blank" rel="noreferrer" className="py-2 underline underline-offset-4 hover:text-foreground">Patreon</a>
            <a href="https://buymeacoffee.com/rupertgermann" target="_blank" rel="noreferrer" className="py-2 underline underline-offset-4 hover:text-foreground">Buy Me a Coffee</a>
          </div>
        </div>
      </footer>
    </RecipeStorageBoundary>
  </ThemeProvider>
);

export default App;
