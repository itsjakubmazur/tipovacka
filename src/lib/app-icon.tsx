import { MARK } from "@/lib/logo";

/** Yellow on black, edge to edge: every system cuts its own shape out of the
 * square. The mark stays inside the middle 80 %, which is all that Android
 * promises to keep, so the same picture serves as the maskable icon. */
export function AppIcon({ size }: { size: number }) {
  const mark = Math.round(size * 0.68);
  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: "#000000",
      }}
    >
      <svg width={mark} height={mark} viewBox="0 0 100 100">
        <path d={MARK} fill="#FFD400" />
      </svg>
    </div>
  );
}
