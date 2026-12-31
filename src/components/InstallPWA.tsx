import { useEffect, useState } from "react";
import { Download } from "lucide-react";
import { toast } from "sonner";
import { Button } from "./ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "./ui/dialog";

interface InstallPrompt extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export function InstallPWA() {
  const [prompt, setPrompt] = useState<InstallPrompt>();
  const [installed, setInstalled] = useState(() => window.matchMedia("(display-mode: standalone)").matches
    || ("standalone" in navigator && navigator.standalone === true));

  useEffect(() => {
    function ready(event: Event) {
      event.preventDefault();
      setPrompt(event as InstallPrompt);
    }
    const installed = () => setInstalled(true);
    window.addEventListener("beforeinstallprompt", ready);
    window.addEventListener("appinstalled", installed);
    return () => {
      window.removeEventListener("beforeinstallprompt", ready);
      window.removeEventListener("appinstalled", installed);
    };
  }, []);

  if (installed) return null;
  if (prompt) {
    return (
      <Button variant="outline" size="sm" onClick={async () => {
        setPrompt(undefined);
        try {
          await prompt.prompt();
          if ((await prompt.userChoice).outcome === "accepted") setInstalled(true);
        } catch {
          toast.error("Couldn’t open the install prompt. Try your browser’s install menu.");
        }
      }}><Download /> Install app</Button>
    );
  }
  if (!/iPad|iPhone|iPod/.test(navigator.userAgent) && !(navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)) return null;

  return (
    <Dialog>
      <DialogTrigger asChild><Button variant="outline" size="sm"><Download /> Install app</Button></DialogTrigger>
      <DialogContent className="max-w-sm">
        <DialogHeader className="pr-4 text-left">
          <DialogTitle>Add to Home Screen</DialogTitle>
          <DialogDescription>Open this page in Safari, tap Share, then choose Add to Home Screen. Tap Add to confirm.</DialogDescription>
        </DialogHeader>
      </DialogContent>
    </Dialog>
  );
}
