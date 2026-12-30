import { Logo3D } from "@/components/logo-3d";
import { cn } from "@/lib/utils";

/** Branded loading state: the logo as a solid medal swaying, its
 * spikes meeting each time it faces you (see .logo-3d in globals.css). Used by the route loading.tsx
 * files instead of skeleton boxes. */
export function BrandLoader({ className }: { className?: string }) {
  return (
    <div role="status" className={cn("flex min-h-[70vh] flex-col items-center justify-center px-4", className)}>
      <Logo3D className="size-24 dark:text-accent" />
      <span className="sr-only">Načítám…</span>
    </div>
  );
}
