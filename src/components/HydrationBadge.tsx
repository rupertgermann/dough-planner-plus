import { Droplets } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "./ui/popover";

export function HydrationBadge({ value }: { value: string }) {
  return (
    <Popover>
      <PopoverTrigger className="inline-flex items-center gap-1 text-success underline decoration-dotted underline-offset-4">
        <Droplets size={16} /><span>{value}%</span> hydration
      </PopoverTrigger>
      <PopoverContent aria-label="Estimated dough hydration" collisionPadding={8} className="max-h-[var(--radix-popover-content-available-height)] max-w-[calc(100vw-1rem)] space-y-1 overflow-y-auto text-sm">
        <p className="font-semibold">Estimated dough hydration</p>
        <p className="text-muted-foreground">Water and milk divided by the total flour weight. Liquid volumes are estimated at 1 g per ml. Starter is excluded.</p>
      </PopoverContent>
    </Popover>
  );
}
