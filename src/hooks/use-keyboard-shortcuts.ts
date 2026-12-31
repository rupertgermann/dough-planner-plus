import { useEffect } from "react";

type ShortcutHandler = (e: KeyboardEvent) => void;

interface Shortcut {
  key: string;
  ctrl?: boolean;
  meta?: boolean;
  handler: ShortcutHandler;
}

export function useKeyboardShortcuts(shortcuts: Shortcut[]) {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing || e.altKey || e.shiftKey) return;
      const editing = e.target instanceof Element && e.target.closest('input, textarea, select, [contenteditable], [role="combobox"], [role="radiogroup"]');
      for (const s of shortcuts) {
        const ctrlOrMeta = s.ctrl || s.meta;
        if (
          e.key.toLowerCase() === s.key.toLowerCase() &&
          (ctrlOrMeta ? e.ctrlKey || e.metaKey : !e.ctrlKey && !e.metaKey && !editing)
        ) {
          if (document.querySelector('[aria-modal="true"], [role="dialog"], [role="alertdialog"], [role="menu"]')) return;
          e.preventDefault();
          s.handler(e);
          return;
        }
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [shortcuts]);
}
