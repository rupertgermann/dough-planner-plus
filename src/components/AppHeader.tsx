import { useEffect, useLayoutEffect, useRef, type ReactNode } from "react";
import { Link, useLocation, useNavigationType } from "react-router-dom";
import { ThemeToggle } from "./ThemeToggle";
import { cn } from "@/lib/utils";
import { useLibraryPath } from "@/hooks/use-library-path";

export function AppHeader({ children, title, sticky }: { children?: ReactNode; title?: string; sticky?: boolean }) {
  const library = useLibraryPath();
  const { pathname, hash, key } = useLocation();
  const navigationType = useNavigationType();
  const previous = useRef<string>();
  useLayoutEffect(() => {
    const changed = previous.current !== pathname;
    previous.current = pathname;
    const target = hash && document.getElementById(hash.slice(1));
    if (target) {
      target.scrollIntoView?.();
      target.focus({ preventScroll: true });
    } else if (changed) {
      document.documentElement.scrollTop = 0;
      if (navigationType !== "POP") document.getElementById("main")?.focus({ preventScroll: true });
    }
  }, [pathname, hash, key, navigationType]);
  useEffect(() => {
    document.title = title || "Dough Planner Plus";
    return () => { document.title = "Dough Planner Plus"; };
  }, [title]);

  return (
    <header className={cn("border-b bg-background print:hidden", sticky && "editor-toolbar top-0 z-30")}>
      <div className="shell flex min-h-16 items-center justify-between gap-2 sm:min-h-[76px]">
        <div className="min-w-0 flex-1 [container-type:inline-size]">
          <Link to={library} aria-label="Dough Planner Plus home" className="inline-flex max-w-full items-center gap-1.5 whitespace-nowrap rounded-md text-foreground sm:gap-2.5">
            <img src="/loaf.svg" alt="" width="42" height="35" className="w-8 max-[359px]:w-6 sm:w-[42px] dark:brightness-125" />
            <span className={cn("wordmark mt-1 truncate pt-0.5 font-serif text-xl max-[359px]:text-base font-semibold leading-none tracking-tight sm:text-[1.65rem]", sticky && "hidden sm:block")}>
              Dough Planner<span className="ml-0.5 text-primary">+</span>
            </span>
          </Link>
        </div>
        <div className="flex shrink-0 items-center sm:gap-1">
          {children}
          {!sticky && <>
            {children && <div className="mx-2 hidden h-5 w-px bg-border sm:block" />}
            <ThemeToggle />
          </>}
        </div>
      </div>
    </header>
  );
}
