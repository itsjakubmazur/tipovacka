import { LogoStrike } from "@/components/logo";
import { cn } from "@/lib/utils";

/** Branded loading state: the two spikes of the logo shooting out of the ring
 * and meeting (see .logo-loop in globals.css). Used by the route loading.tsx
 * files instead of skeleton boxes. */
export function BrandLoader({ className }: { className?: string }) {
  return (
    <div role="status" className={cn("flex min-h-[70vh] flex-col items-center justify-center px-4", className)}>
      <LogoStrike className="size-24 dark:text-accent" />
      <span className="sr-only">Načítám…</span>
    </div>
  );
}
