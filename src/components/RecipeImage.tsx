import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Brush, Camera, Check, Crop, ImagePlus, LoaderCircle, RotateCcw, Sparkles, Upload } from "lucide-react";
import { art, automatic } from "@/lib/bread-art";
import { loadPhoto } from "@/lib/cover-image";
import { generatedImage, imageSubject, type ImageRequest } from "@/lib/image-generation";
import { cn } from "@/lib/utils";
import { ILLUSTRATIONS, type Recipe, type RecipeCover } from "@/types/recipe";
import { BreadArt } from "./BreadArt";
import { ImageCropper } from "./ImageCropper";
import { Button } from "./ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "./ui/dialog";

type Subject = Pick<Recipe, "cover" | "name" | "tags" | "ingredients" | "bakeLog">;
type Source = { image: HTMLImageElement; prompt?: string };
type Job =
  | { type: "open"; photo: File | string; prompt?: string }
  | { type: "check" }
  | { type: "create"; subject: ImageRequest };

interface Props {
  recipe: Subject;
  editing?: boolean;
  onChange: (cover: RecipeCover | undefined, previous: RecipeCover | undefined) => void;
}

export function RecipeImage({ recipe, editing, onChange }: Props) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <button type="button" className={cn("group relative shrink-0 rounded-lg print:hidden",
          editing ? "w-20" : "col-start-2 row-start-1 w-24 sm:row-span-2 sm:w-56")}
          aria-label="Change image" title="Change image">
          <BreadArt recipe={recipe} className={cn("aspect-video w-full rounded-md", !editing && "sm:rounded-lg")} />
          <span className={cn("absolute bottom-1 right-1 inline-flex items-center gap-1.5 rounded-full bg-card p-1.5 text-foreground shadow-sm group-hover:text-primary group-focus-visible:text-primary",
            !editing && "sm:bottom-2 sm:right-2 sm:p-2")}>
            <ImagePlus size={editing ? 14 : 16} />
            {!editing && <span className="hidden pr-1 text-xs font-semibold sm:group-hover:inline sm:group-focus-visible:inline">Change image</span>}
          </span>
        </button>
      </DialogTrigger>
      <DialogContent className="flex max-w-[34rem] flex-col gap-4 p-4 sm:p-6">
        <ImageChooser recipe={recipe} editing={editing} onChange={(cover, previous) => {
          onChange(cover, previous);
          setOpen(false);
        }} />
      </DialogContent>
    </Dialog>
  );
}

async function nextImageStep(job: Job, signal: AbortSignal): Promise<"generate" | Source> {
  if (job.type === "open") {
    if (job.photo instanceof File && (job.photo.type === "image/svg+xml" || job.photo.size > 25 * 1024 * 1024)) {
      throw new Error("Choose a photo under 25 MB, such as a JPEG, PNG or WebP.");
    }
    return { image: await loadPhoto(job.photo), prompt: job.prompt };
  }

  if (!navigator.onLine) throw new Error("Image generation needs a connection. You can still choose a photo or illustration.");
  const response = await fetch("/api/recipe-image", job.type === "check"
    ? { signal: AbortSignal.any([signal, AbortSignal.timeout(8_000)]) }
    : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(job.subject), signal });
  const body = await response.json().catch(() => null);
  if (typeof body?.error === "string") throw new Error(body.error);
  if (response.ok && job.type === "check" && body?.available === true) return "generate";
  const result = generatedImage.safeParse(body);
  if (!response.ok || job.type !== "create" || !result.success) {
    throw new Error("Image generation is unavailable here. Choose a photo or illustration instead.");
  }
  signal.throwIfAborted();
  const image = await loadPhoto(result.data.data).catch(() => { throw new Error("The generated image couldn’t be opened. Try a different style."); });
  return { image, prompt: result.data.prompt };
}

function ImageChooser({ recipe, editing, onChange }: Props) {
  const [initial] = useState(recipe.cover);
  const [selected, setSelected] = useState(initial);
  const [step, setStep] = useState<"choose" | "generate" | Source>("choose");
  const [style, setStyle] = useState<ImageRequest["style"]>("illustration");
  const [generated, setGenerated] = useState<Source>();
  const [error, setError] = useState("");
  const [pending, setPending] = useState<Job["type"]>();
  const loading = !!pending;
  const task = useRef<AbortController>();
  const file = useRef<HTMLInputElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const previousStep = useRef(step);
  const alert = useRef<HTMLParagraphElement>(null);
  const auto = automatic(recipe);
  const action = editing ? "Use image" : "Save image";
  const photos = recipe.bakeLog.flatMap(entry => entry.photos ?? []);

  useEffect(() => () => task.current?.abort(), []);
  useLayoutEffect(() => {
    // Let the dialog establish its focus trap before moving focus between screens.
    if (previousStep.current === step) return;
    previousStep.current = step;
    title.current?.focus({ preventScroll: true });
    const dialog = title.current?.closest('[role="dialog"]');
    if (dialog) dialog.scrollTop = 0;
  }, [step]);
  useLayoutEffect(() => {
    if (error) alert.current?.scrollIntoView?.({ block: "nearest" });
  }, [error]);

  function back() {
    task.current?.abort();
    setPending(undefined);
    setError("");
    setStep("choose");
  }

  function save(cover: RecipeCover | undefined) {
    try {
      onChange(cover, initial);
    } catch (reason) {
      setError(reason instanceof DOMException && reason.name === "QuotaExceededError"
        ? "Storage is full. Your previous image is safe. Free up space or choose an illustration."
        : reason instanceof Error ? reason.message : "Couldn’t save this image.");
    }
  }

  async function prepare(job: Job) {
    if (loading) return;
    if (job.type === "check" && !recipe.name.trim()) {
      setError("Enter a recipe name first so the image matches your bake.");
      return;
    }
    const request = new AbortController();
    task.current = request;
    setPending(job.type);
    setError("");
    try {
      const next = await nextImageStep(job, request.signal);
      if (request.signal.aborted) return;
      if (job.type === "create" && next !== "generate") setGenerated(next);
      setStep(next);
    } catch (reason) {
      if (request.signal.aborted) return;
      const fallback = job.type === "open" ? "Couldn’t open this photo. Try a JPEG, PNG or WebP."
        : "Couldn’t reach the image service. Check your connection or choose a photo.";
      setError(reason instanceof Error && reason.name === "Error" ? reason.message : fallback);
    } finally {
      if (!request.signal.aborted) setPending(undefined);
    }
  }

  const warning = error && (
    <p ref={alert} role="alert" className="shrink-0 rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>
  );
  return (
    <>
      <div className="min-w-0 shrink-0 pr-8">
        <DialogTitle ref={title} tabIndex={-1} className="pt-1 text-2xl min-[380px]:text-[1.75rem]">
          {step === "choose" ? "Change image" : step === "generate" ? "Generate image" : "Crop image"}
        </DialogTitle>
        <DialogDescription className="mt-1 truncate">{recipe.name.trim() || "New recipe"}</DialogDescription>
      </div>
      {step === "choose" && <>
        <div className="-m-1.5 grid shrink-0 grid-cols-1 gap-4 p-1.5 [@media(min-height:40rem)]:shrink [@media(min-height:40rem)]:overflow-y-auto">
          <div className="grid gap-2 min-[410px]:grid-cols-2">
            <input ref={file} type="file" accept="image/*" hidden aria-label="Upload recipe image" onChange={event => {
              const chosen = event.currentTarget.files?.[0];
              event.currentTarget.value = "";
              if (chosen) prepare({ type: "open", photo: chosen });
            }} />
            <Button variant="outline" disabled={loading} onClick={() => file.current?.click()}>
              {pending === "open" ? <><LoaderCircle className="animate-spin" /> Opening photo…</> : <><Upload /> Upload photo</>}
            </Button>
            <Button variant="outline" disabled={loading} onClick={() => prepare({ type: "check" })}>
              {pending === "check" ? <><LoaderCircle className="animate-spin" /> Checking…</> : <><Sparkles /> Generate with AI</>}
            </Button>
          </div>
          {warning}
          {initial?.kind === "image" && (
            <button type="button" className="flex items-center gap-3 text-left text-sm font-medium hover:text-primary" disabled={loading}
              onClick={() => prepare({ type: "open", photo: initial.data, prompt: initial.prompt })}>
              <BreadArt recipe={{ ...recipe, cover: initial }} className="aspect-video w-20 shrink-0 rounded-md" />
              <Crop size={16} /> Adjust current image
            </button>
          )}
          {generated && (
            <button type="button" className="flex items-center gap-3 text-left text-sm font-medium hover:text-primary" disabled={loading}
              onClick={() => { setError(""); setStep(generated); }}>
              <img className="aspect-video w-20 rounded-md bg-muted object-cover" alt="" src={generated.image.src} />
              <Sparkles size={16} /> Use generated image
            </button>
          )}
          {photos.length > 0 && (
            <fieldset className="min-w-0">
              <legend className="mb-2 text-sm font-semibold">From the bake log</legend>
              <div className="-m-1.5 grid max-h-36 grid-cols-4 gap-2 overflow-auto p-1.5 sm:grid-cols-5">
                {photos.map((src, index) => (
                  <button key={index} type="button" className="overflow-hidden rounded-md hover:ring-2 hover:ring-primary" disabled={loading}
                    onClick={() => prepare({ type: "open", photo: src })}>
                    <img className="aspect-video w-full object-cover" src={src} loading="lazy" alt={`Use bake photo ${index + 1}`} />
                  </button>
                ))}
              </div>
            </fieldset>
          )}
          <div>
            <div className="mb-2 flex flex-wrap items-center justify-between gap-x-2">
              <h3 className="text-sm font-semibold">Illustrations</h3>
              <button type="button" className="inline-link min-h-9 text-[13px] disabled:cursor-default disabled:text-muted-foreground disabled:no-underline"
                disabled={!selected || loading} onClick={() => { setError(""); setSelected(undefined); }}>
                {selected ? <><RotateCcw size={14} /> Restore default</> : `Automatic · ${art[auto].label}`}
              </button>
            </div>
            <div className="grid grid-cols-3 gap-2.5" role="group" aria-label="Choose an illustration">
              {ILLUSTRATIONS.map(id => {
                const active = selected?.kind === "illustration" && selected.id === id;
                return (
                  <button key={id} type="button" className="group relative min-w-0 rounded-md" aria-pressed={active} disabled={loading}
                    onClick={() => { setError(""); setSelected({ kind: "illustration", id }); }}>
                    <BreadArt recipe={{ name: "", tags: [], cover: { kind: "illustration", id } }}
                      className={cn("aspect-video rounded-md ring-primary group-hover:ring-1", active && "ring-2 ring-offset-2 ring-offset-card")} />
                    <span className={cn("mt-1.5 block text-xs font-medium", active && "text-primary")}>{art[id].label}</span>
                    {active && <span className="absolute right-1 top-1 rounded-full bg-primary p-1 text-primary-foreground"><Check size={13} /></span>}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
        <div className="flex shrink-0 flex-wrap justify-end gap-2 border-t pt-4 max-[375px]:[&_button]:px-2.5">
          <DialogClose asChild><Button variant="ghost">Cancel</Button></DialogClose>
          <Button onClick={() => save(selected)} disabled={loading || selected === initial ||
            (selected?.kind === "illustration" && initial?.kind === "illustration" && selected.id === initial.id)}>
            {action}
          </Button>
        </div>
      </>}
      {step === "generate" && <>
        <fieldset className="grid min-w-0 gap-2" disabled={loading}>
          <legend className="mb-2 text-sm font-semibold">Image style</legend>
          {(["illustration", "photo"] as const).map(value => (
            <label key={value} className={cn("flex cursor-pointer items-center gap-3 rounded-lg border p-3 sm:p-4",
              value === style ? "border-primary bg-accent" : "hover:border-input")}>
              {value === "illustration" ? <Brush className="text-primary" /> : <Camera className="text-primary" />}
              <span className="flex-1 text-sm">
                <strong className="block font-semibold">{value === "illustration" ? "Illustration" : "Photograph"}</strong>
                <span className="text-muted-foreground">{value === "illustration" ? "Pen and watercolor, like the recipe library." : "Realistic bread in natural light."}</span>
              </span>
              <input type="radio" name="style" value={value} className="size-5 accent-primary" checked={style === value} onChange={() => setStyle(value)} />
            </label>
          ))}
        </fieldset>
        <p className="text-sm leading-relaxed text-muted-foreground">
          OpenAI receives the recipe name, ingredient names and style. Generating an image may incur API charges.
        </p>
        {loading && <p role="status" className="flex gap-2 text-sm"><LoaderCircle size={18} className="animate-spin" /> Creating your image. This can take a minute.</p>}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-4">
          <Button variant="ghost" onClick={back}>{loading ? "Cancel" : "Back"}</Button>
          <Button onClick={() => prepare({ type: "create", subject: imageSubject(recipe, style) })} disabled={loading || !recipe.name.trim()}>
            <Sparkles /> {loading ? "Generating…" : generated ? "Generate again" : "Generate image"}
          </Button>
        </div>
      </>}
      {typeof step !== "string" && (
        <ImageCropper image={step.image} prompt={step.prompt} paper={art[auto].paper} action={action} onBack={back} onSave={save}
          adjusting={initial?.kind === "image" && initial.data === step.image.src} />
      )}
      {step !== "choose" && warning}
    </>
  );
}
