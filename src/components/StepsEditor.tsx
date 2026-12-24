import { flushSync } from "react-dom";
import { DndContext, closestCenter, KeyboardSensor, PointerSensor, useSensor, useSensors } from "@dnd-kit/core";
import { arrayMove, SortableContext, sortableKeyboardCoordinates, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { Clock3, Plus } from "lucide-react";
import { Button } from "./ui/button";
import SortableStep from "./SortableStep";
import { useRemoveRow } from "@/hooks/use-remove-row";
import { generateId } from "@/lib/storage";
import { formatDuration, totalMinutes } from "@/lib/recipe";
import type { BakingStep } from "@/types/recipe";

export function StepsEditor({ steps, onChange, problem }: {
  steps: BakingStep[];
  onChange: (steps: BakingStep[]) => void;
  problem?: { field: string; message: string };
}) {
  const remove = useRemoveRow("step", steps, onChange);
  const position = (id: string | number) => steps.findIndex(step => step.id === id) + 1;
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  function insert(index: number) {
    const blank = { id: generateId(), name: "", durationMinutes: 0, instructions: "" };
    flushSync(() => onChange([...steps.slice(0, index), blank, ...steps.slice(index)]));
    document.getElementById(`step-${index}-name`)?.focus();
  }

  const invalidDuration = steps.some(step => !Number.isSafeInteger(step.durationMinutes) || step.durationMinutes < 0);
  return (
    <section className="panel" aria-labelledby="steps-heading">
      <div className="section-head">
        <h2 id="steps-heading">Baking steps</h2>
        <span className="flex items-center gap-1.5 text-sm font-medium tabular-nums text-muted-foreground">
          <Clock3 size={16} /> {invalidDuration ? "Check durations" : formatDuration(totalMinutes({ steps }))}
        </span>
      </div>
      <DndContext sensors={sensors} collisionDetection={closestCenter}
        accessibility={{
          screenReaderInstructions: { draggable: "Press space to pick up a step. Use the up and down arrows to move it, space to drop it or Escape to cancel." },
          announcements: {
            onDragStart: ({ active }) => `Picked up step ${position(active.id)}.`,
            onDragOver: ({ over }) => over ? `Position ${position(over.id)} of ${steps.length}.` : "Outside the list.",
            onDragEnd: ({ active, over }) => `Step at position ${position(over?.id ?? active.id)} of ${steps.length}.`,
            onDragCancel: () => "Reordering canceled.",
          },
        }}
        onDragEnd={({ active, over }) => {
          if (over && active.id !== over.id) {
            onChange(arrayMove(steps, position(active.id) - 1, position(over.id) - 1));
          }
        }}>
        <SortableContext items={steps} strategy={verticalListSortingStrategy}>
          <ol className="divide-y">
            {steps.map((step, index) => (
              <SortableStep key={step.id} step={step} index={index} isLast={index === steps.length - 1}
                problem={problem?.field.startsWith(`step-${index}-`) ? problem : undefined}
                onUpdate={change => onChange(steps.map(current => current === step ? { ...current, ...change } : current))}
                onDelete={() => remove(index)}
                onMove={to => onChange(arrayMove(steps, index, to))}
                onInsert={insert} />
            ))}
          </ol>
        </SortableContext>
      </DndContext>
      <Button id="add-step" variant="outline" className="w-full border-dashed" onClick={() => insert(steps.length)}><Plus /> Add step</Button>
    </section>
  );
}
