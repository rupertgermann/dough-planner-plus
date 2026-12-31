import { useCallback, useEffect, useRef, useState } from "react";
import { Camera, ImagePlus, X } from "lucide-react";
import { toast } from "sonner";
import { loadPhoto } from "@/lib/cover-image";
import { Button } from "./ui/button";
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "./ui/dialog";

const limit = 4;
const maxSide = 800;

function toPhoto(source: HTMLImageElement | HTMLVideoElement, width: number, height: number) {
  if (!width || !height) throw new Error("No image available");
  const canvas = document.createElement("canvas");
  const scale = Math.min(1, maxSide / Math.max(width, height));
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Image processing unavailable");
  context.drawImage(source, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.8);
}

async function resizeImage(file: File) {
  const image = await loadPhoto(file);
  return toPhoto(image, image.width, image.height);
}

export function PhotoList({ photos, onRemove }: { photos: string[]; onRemove?: (index: number) => void }) {
  return (
    <div className="flex flex-wrap gap-3">
      {photos.map((src, index) => (
        <div key={index} className="relative">
          <Dialog>
            <DialogTrigger className="block rounded-md print:!block">
              <img src={src} alt={`Bake photo ${index + 1}`} loading="lazy" className="size-24 rounded-md border object-cover" />
            </DialogTrigger>
            <DialogContent aria-describedby={undefined} className="max-w-3xl p-2 [&>button]:bg-background [&>button]:opacity-100">
              <DialogTitle className="sr-only">Photo preview</DialogTitle>
              <img src={src} alt="Bake photo full size" className="mx-auto max-h-[80dvh] rounded-md object-contain" />
            </DialogContent>
          </Dialog>
          {onRemove && (
            <button type="button" aria-label={`Remove photo ${index + 1}`} onClick={() => onRemove(index)}
              className="absolute -right-1.5 -top-1.5 grid size-8 place-items-center rounded-full border bg-card shadow-sm hover:text-destructive">
              <X size={15} />
            </button>
          )}
        </div>
      ))}
    </div>
  );
}

function CameraDialog({ stream, onClose, onPhoto }: { stream: MediaStream; onClose: () => void; onPhoto: (photo: string) => void }) {
  const video = useRef<HTMLVideoElement | null>(null);
  const attach = useCallback((element: HTMLVideoElement | null) => {
    video.current = element;
    if (element) element.srcObject = stream;
  }, [stream]);
  function capture() {
    const source = video.current;
    if (!source) return;
    try {
      onPhoto(toPhoto(source, source.videoWidth, source.videoHeight));
      onClose();
    } catch {
      toast.error("Wait for the camera preview, then try again.");
    }
  }
  return (
    <Dialog open onOpenChange={open => { if (!open) onClose(); }}>
      <DialogContent aria-describedby={undefined}>
        <DialogTitle>Take a photo</DialogTitle>
        <video ref={attach} autoPlay playsInline muted className="max-h-[55dvh] w-full rounded-md bg-black" />
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={capture}><Camera /> Capture</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function BakePhotos({ photos, setPhotos, busy, setBusy }: {
  photos: string[];
  setPhotos: React.Dispatch<React.SetStateAction<string[]>>;
  busy: boolean;
  setBusy: (busy: boolean) => void;
}) {
  const file = useRef<HTMLInputElement>(null);
  const mounted = useRef(true);
  const [camera, setCamera] = useState<MediaStream | null>(null);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      camera?.getTracks().forEach(track => track.stop());
    };
  }, [camera]);

  async function upload(event: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? []);
    event.target.value = "";
    if (!files.length || busy) return;
    const available = limit - photos.length;
    if (files.length > available) toast.error(`Maximum ${limit} photos per entry`);
    if (available < 1) return;
    setBusy(true);
    const results = await Promise.allSettled(files.slice(0, available).map(resizeImage));
    if (!mounted.current) return;
    const loaded = results.flatMap(result => result.status === "fulfilled" ? [result.value] : []);
    const failed = results.length - loaded.length;
    if (loaded.length) setPhotos(current => [...current, ...loaded]);
    if (failed) toast.error(`${failed} ${failed === 1 ? "photo" : "photos"} couldn’t be opened. Try JPEG or PNG.`);
    setBusy(false);
  }

  async function openCamera() {
    setBusy(true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment", width: { ideal: 1280 } } });
      if (mounted.current) setCamera(stream);
      else stream.getTracks().forEach(track => track.stop());
    } catch {
      if (mounted.current) toast.error("Could not access camera — check browser permissions");
    } finally {
      if (mounted.current) setBusy(false);
    }
  }

  return (
    <div className="space-y-3">
      <p className="text-sm font-medium">Photos ({photos.length}/{limit})</p>
      {!!photos.length && <PhotoList photos={photos} onRemove={index => setPhotos(current => current.filter((_, i) => i !== index))} />}
      {photos.length < limit && (
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={() => file.current?.click()} disabled={busy}><ImagePlus /> Gallery</Button>
          {navigator.mediaDevices?.getUserMedia && <Button variant="outline" size="sm" onClick={openCamera} disabled={busy}><Camera /> Camera</Button>}
        </div>
      )}
      <input ref={file} type="file" accept="image/*" multiple hidden onChange={upload} aria-label="Upload bake photos" />
      {busy && <span role="status" className="text-sm text-muted-foreground">Preparing photos…</span>}
      {camera && <CameraDialog stream={camera} onClose={() => setCamera(null)} onPhoto={photo => setPhotos(current => [...current, photo])} />}
    </div>
  );
}
