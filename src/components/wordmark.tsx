import { LogoWordmark } from "@/components/logo";
import { Logo3D } from "@/components/logo-3d";
import { Tilt } from "@/components/tilt";
import { cn } from "@/lib/utils";

/** The full lockup for the front door: mark above the name, so the logged-out
 * pages read as the same product as everything behind the login. The medal
 * swings round, the spikes meet and the name is wiped in after them. All black on the light page, where
 * yellow lettering would not be readable. */
export function Wordmark({ className, compact = false }: { className?: string; compact?: boolean }) {
  return (
    <span className={cn("logo-intro flex flex-col items-center", compact ? "gap-4" : "gap-6", className)}>
      <Tilt>
        <Logo3D once className={cn("dark:text-accent", compact ? "size-20" : "size-32")} />
      </Tilt>
      <LogoWordmark
        className={cn("slant-wipe", compact ? "h-7" : "h-9 sm:h-11")}
        accentClassName="dark:text-accent"
      />
      <span className="sr-only">Tipovačka</span>
    </span>
  );
}
