import { MARK_RING, SPIKE, SPIKE_ANGLE } from "@/lib/logo";
import { cn } from "@/lib/utils";

/** How many slices the medal is cut into. They sit closer together than the
 * eye can tell apart at the angles used, and each is a layer for the phone to
 * move, so no more than it takes. */
const SLICES = 8;

/** One flat piece of the logo repeated backwards into a solid one: both faces
 * in the text colour, the edge between them shaded (see .logo-3d-edge). */
function Solid({ className, children }: { className?: string; children: React.ReactNode }) {
  return Array.from({ length: SLICES }, (_, i) => SLICES - 1 - i).map((i) => (
    <svg
      key={i}
      viewBox="0 0 100 100"
      fill="currentColor"
      className={cn("logo-3d-slice", i > 0 && i < SLICES - 1 && "logo-3d-edge", className)}
      style={{ "--at": i / (SLICES - 1) } as React.CSSProperties}
    >
      {children}
    </svg>
  ));
}

/** The mark as a solid medal. It swings round to face you while the two spikes
 * fly in, one from in front and one from behind, and meet as it stops. With
 * `once` that happens a single time; otherwise it sways for as long as
 * something loads. At rest its
 * face is exactly LogoMark, which is also all that anyone who asked for less
 * motion sees. Plain CSS, so it runs before any script has loaded. */
export function Logo3D({ className, once = false }: { className?: string; once?: boolean }) {
  return (
    <span aria-hidden className={cn("logo-3d block shrink-0", once ? "logo-3d-once" : "logo-3d-loop", className)}>
      <span className="logo-3d-body">
        <Solid>
          <path d={MARK_RING} />
        </Solid>
        {[1, -1].map((side) => (
          <span key={side} className="logo-3d-spike" style={{ "--side": side } as React.CSSProperties}>
            <Solid className="logo-cut">
              <path d={SPIKE} transform={`rotate(${side === 1 ? SPIKE_ANGLE : SPIKE_ANGLE + 180} 50 50)`} />
            </Solid>
          </span>
        ))}
      </span>
    </span>
  );
}
