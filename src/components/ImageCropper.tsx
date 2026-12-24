import { useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { RotateCcw } from "lucide-react";
import { drawCrop, encodeCrop, frame, position, type Crop } from "@/lib/cover-image";
import type { RecipeCover } from "@/types/recipe";
import { Button } from "./ui/button";

interface Props {
  image: HTMLImageElement;
  paper: string;
  prompt?: string;
  adjusting: boolean;
  action: string;
  onBack: () => void;
  onSave: (cover: RecipeCover) => void;
}

export function ImageCropper({ image, paper, prompt, adjusting, action, onBack, onSave }: Props) {
  const preview = useRef<HTMLCanvasElement>(null);
  const drag = useRef<{ start: Crop; x: number; y: number; moved: boolean }>();
  const [crop, setCrop] = useState(() => frame(image));
  const [error, setError] = useState("");
  const fits = crop.width === image.naturalWidth && crop.height === image.naturalHeight;
  const original = frame(image);
  const centered = crop.zoom === 1 && crop.x === original.x && crop.y === original.y;
  useLayoutEffect(() => {
    try {
      drawCrop(preview.current, image, crop);
      setError("");
    } catch {
      setError("Couldn’t preview this image. Choose a different photo.");
    }
  }, [crop, image]);

  function move(event: PointerEvent<HTMLButtonElement>) {
    const held = drag.current;
    if (!held || !event.isPrimary) return;
    const dx = event.clientX - held.x;
    const dy = event.clientY - held.y;
    if (!held.moved && Math.hypot(dx, dy) < 3) return;
    held.moved = true;
    const { start } = held;
    const ratio = start.width / event.currentTarget.getBoundingClientRect().width;
    setCrop(position(image, start, start.x - dx * ratio, start.y - dy * ratio));
  }

  function release(event: PointerEvent<HTMLButtonElement>) {
    if (!event.isPrimary || !drag.current) return;
    const { moved, start } = drag.current;
    drag.current = undefined;
    if (moved) return;
    // A single tap centers the selected point without requiring a drag.
    const box = event.currentTarget.getBoundingClientRect();
    const x = start.x + ((event.clientX - box.left) / box.width - 0.5) * start.width;
    const y = start.y + ((event.clientY - box.top) / box.height - 0.5) * start.height;
    setCrop(position(image, start, x, y));
  }

  function reposition(event: KeyboardEvent<HTMLButtonElement>) {
    const step = event.shiftKey ? 1 : crop.width / 24;
    const dx = event.key === "ArrowRight" ? -step : event.key === "ArrowLeft" ? step : 0;
    const dy = event.key === "ArrowDown" ? -step : event.key === "ArrowUp" ? step : 0;
    if (dx || dy) {
      event.preventDefault();
      setCrop(position(image, crop, crop.x + dx, crop.y + dy));
    }
  }

  function save() {
    try {
      onSave({ kind: "image", data: encodeCrop(preview.current), prompt });
    } catch {
      setError("This photo couldn’t be resized. Choose a different image.");
    }
  }

  return (
    <>
      <button type="button" aria-label="Position image" aria-describedby="crop-help" onKeyDown={reposition} disabled={fits}
        className="group relative block w-full shrink-0 cursor-grab touch-none overflow-hidden rounded-md active:cursor-grabbing disabled:cursor-default disabled:touch-auto"
        style={{ backgroundColor: `hsl(var(--${paper}))` }}
        onPointerDown={event => {
          if (!event.isPrimary || event.button !== 0) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          drag.current = { start: crop, x: event.clientX, y: event.clientY, moved: false };
        }}
        onPointerMove={move} onPointerUp={release} onLostPointerCapture={() => { drag.current = undefined; }}
        onClick={event => { if (!event.detail) setCrop(frame(image, crop.zoom)); }}>
        <canvas width={800} height={450} ref={preview} aria-hidden className="block aspect-video w-full" />
        <span className="pointer-events-none absolute inset-x-1/3 inset-y-0 hidden border-x border-white/70 group-active:block" />
        <span className="pointer-events-none absolute inset-x-0 inset-y-1/3 hidden border-y border-white/70 group-active:block" />
      </button>
      <div className="shrink-0">
        <div className="flex items-center justify-between gap-2 text-sm font-medium">
          <label htmlFor="cover-zoom">Zoom <span className="ml-1 text-muted-foreground tabular-nums">{Math.round(crop.zoom * 100)}%</span></label>
          <button type="button" className="inline-link min-h-9 disabled:text-muted-foreground disabled:no-underline"
            disabled={centered} onClick={() => setCrop(original)}><RotateCcw size={14} /> Reset crop</button>
        </div>
        <input id="cover-zoom" type="range" min={100} max={400} value={Math.round(crop.zoom * 100)} aria-valuetext={`${Math.round(crop.zoom * 100)}%`}
          onChange={event => setCrop(frame(image, Number(event.target.value) / 100, crop))}
          className="block h-8 w-full cursor-pointer accent-primary" />
        <p id="crop-help" className="mt-1 text-sm leading-relaxed text-muted-foreground">
          {fits ? "Zoom in to reposition the image." : "Drag, tap or use the arrow keys to reposition."} Only the area shown is saved.
        </p>
      </div>
      {prompt && <details className="shrink-0 text-sm">
        <summary className="cursor-pointer font-medium">Generation prompt</summary>
        <p className="mt-2 whitespace-pre-line text-muted-foreground">{prompt}</p>
      </details>}
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t pt-4">
        <Button variant="ghost" onClick={onBack}>Back</Button>
        <Button onClick={save} disabled={!!error || (adjusting && fits)}>{action}</Button>
      </div>
    </>
  );
}
