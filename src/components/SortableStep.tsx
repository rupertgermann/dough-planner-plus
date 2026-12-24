import { useRef, useState } from "react";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { ArrowDown, ArrowUp, Ellipsis, GripVertical, ListPlus, Trash2 } from "lucide-react";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Textarea } from "./ui/textarea";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "./ui/dropdown-menu";
import type { BakingStep } from "@/types/recipe";
import { cn } from "@/lib/utils";

interface SortableStepProps {
  step: BakingStep;
  index: number;
  isLast: boolean;
  onUpdate: (change: Partial<BakingStep>) => void;
  onDelete: () => void;
  onMove: (to: number) => void;
  onInsert: (at: number) => void;
  problem?: { field: string; message: string };
}

export default function SortableStep({ step, index, isLast, onUpdate, onDelete, onMove, onInsert, problem }: SortableStepProps) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id: step.id });
  const [hours, setHours] = useState(step.durationMinutes >= 120 && step.durationMinutes % 60 === 0);
  const inserted = useRef<number>();
  const invalid = problem?.field.split("-")[2];
  const position = index + 1;
  const name = step.name || `step ${position}`;
  const [duration, setDuration] = useState(() => step.durationMinutes ? String(step.durationMinutes / (hours ? 60 : 1)) : "");
  function insert(at: number) {
    inserted.current = at;
    onInsert(at);
  }
  function changeDuration(value: string, inHours: boolean) {
    setDuration(value);
    setHours(inHours);
    onUpdate({ durationMinutes: inHours ? Number((Number(value) * 60).toFixed(8)) : Number(value) });
  }

  return (
    <li ref={setNodeRef} style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn("relative grid grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-2 bg-card py-4 sm:gap-x-3", isDragging && "z-10 rounded-md shadow-lg ring-1 ring-border")}>
      <button ref={setActivatorNodeRef} {...attributes} {...listeners} type="button" aria-label={`Reorder step ${position}: ${name}`}
        className="flex min-h-11 touch-none flex-col items-center gap-1 rounded-md pt-2 text-muted-foreground hover:text-primary active:cursor-grabbing sm:cursor-grab">
        <span className="grid size-6 place-items-center rounded-full bg-secondary text-xs font-semibold">{position}</span>
        <GripVertical size={17} />
      </button>
      <div className="contents min-w-0 items-center gap-2 min-[380px]:grid sm:grid-cols-[minmax(0,1fr)_9.75rem]">
        <Input id={`step-${index}-name`} aria-label={`Step ${position} name`} aria-invalid={invalid === "name"} aria-describedby={invalid === "name" ? "step-error" : undefined}
          placeholder="Step name" value={step.name} onChange={event => onUpdate({ name: event.target.value })} />
        <div className="col-span-full flex min-w-0 rounded-md min-[380px]:col-auto">
          <Input type="number" step={hours ? "any" : 1} inputMode={hours ? "decimal" : "numeric"} min={0} id={`step-${index}-duration`}
            aria-label={`Step ${position} duration in ${hours ? "hours" : "minutes"}`} aria-invalid={invalid === "duration"} aria-describedby={invalid === "duration" ? "step-error" : undefined}
            className="rounded-r-none px-2.5 tabular-nums focus-visible:z-10" placeholder="0"
            value={duration} onChange={event => changeDuration(event.target.value, hours)} />
          <select aria-label={`Step ${position} time unit`} value={hours ? "h" : "min"}
            onChange={event => changeDuration(duration, event.target.value === "h")}
            className="w-[4.5rem] shrink-0 rounded-r-md border border-l-0 border-input bg-muted px-1 text-sm font-medium">
            <option value="min">min</option>
            <option value="h">hours</option>
          </select>
        </div>
      </div>
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger asChild>
          <Button size="icon" variant="ghost" className="col-start-3 row-start-1 -mr-2 mt-0.5 text-muted-foreground" aria-label={`Step ${position} actions`}><Ellipsis /></Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" onCloseAutoFocus={event => {
          if (inserted.current === undefined) return;
          event.preventDefault();
          document.getElementById(`step-${inserted.current}-name`)?.focus();
          inserted.current = undefined;
        }}>
          <DropdownMenuItem disabled={index === 0} onSelect={() => onMove(index - 1)}><ArrowUp /> Move up</DropdownMenuItem>
          <DropdownMenuItem disabled={isLast} onSelect={() => onMove(index + 1)}><ArrowDown /> Move down</DropdownMenuItem>
          <DropdownMenuItem onSelect={() => insert(index)}><ListPlus /> Insert above</DropdownMenuItem>
          <DropdownMenuItem onSelect={() => insert(index + 1)}><ListPlus /> Insert below</DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={onDelete} className="text-destructive focus:text-destructive"><Trash2 /> Remove step</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <Textarea aria-label={`Step ${position} instructions`} className="col-span-full sm:col-span-1 sm:col-start-2"
        rows={2} placeholder="Instructions" value={step.instructions} onChange={event => onUpdate({ instructions: event.target.value })} />
      {problem && <p id="step-error" role="alert" className="col-span-full text-sm text-destructive">{problem.message}</p>}
    </li>
  );
}
