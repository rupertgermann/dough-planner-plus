import { useLayoutEffect, useRef } from "react";
import { toast } from "sonner";

// Undo restores only this row, even if other fields have changed in the meantime.
export function useRemoveRow<T extends { name: string }>(kind: "step" | "ingredient", rows: T[], change: (rows: T[]) => void) {
  const latest = useRef({ rows, change });
  const notice = useRef<string | number>();
  useLayoutEffect(() => {
    latest.current = { rows, change };
  });
  useLayoutEffect(() => () => {
    if (notice.current !== undefined) toast.dismiss(notice.current);
  }, []);

  function focus(index: number) {
    requestAnimationFrame(() => {
      const field = document.getElementById(`${kind}-${index}-name`) ?? document.getElementById(`add-${kind}`);
      field?.focus();
    });
  }

  return (index: number) => {
    const row = rows[index];
    let restored = false;
    change(rows.filter(item => item !== row));
    focus(Math.min(index, rows.length - 2));
    notice.current = toast.success(row.name.trim() ? `Removed “${row.name.trim()}”` : `Removed ${kind}`, {
      id: notice.current,
      duration: 8000,
      action: {
        label: "Undo",
        onClick(event) {
          if (restored) return;
          restored = true;
          event.currentTarget.blur();
          const next = latest.current.rows.slice();
          const position = Math.min(index, next.length);
          next.splice(position, 0, row);
          latest.current.change(next);
          focus(position);
        },
      },
    });
  };
}
