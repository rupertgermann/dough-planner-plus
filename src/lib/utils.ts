import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

// A repeat tap on a field peeking out below a sticky bar won't fire focus again.
export function revealField({ target, currentTarget }: React.MouseEvent<HTMLElement>) {
  if (!(target instanceof HTMLElement) || !target.matches("input:not([type=file]), textarea, select")) return;
  if (!currentTarget.contains(target)) return;
  const bar = document.querySelector(".editor-toolbar, .recipe-jumps");
  if (bar && target.getBoundingClientRect().top < bar.getBoundingClientRect().bottom) {
    target.scrollIntoView?.({ block: "nearest", inline: "nearest" });
  }
}
