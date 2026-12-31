"use client";

import { useRouter } from "next/navigation";
import { useCallback, useRef } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { useDialog } from "@/lib/use-dialog";

export function Modal({
  children,
  onClose,
  label,
}: {
  children: React.ReactNode;
  label?: string;
  /** For a dialog that isn't a route of its own (opened from inside a card
   * rather than navigated to). Without it, dismissing goes back in history,
   * which is what the intercepting-route modals want. */
  onClose?: () => void;
}) {
  const router = useRouter();
  const panelRef = useRef<HTMLDivElement>(null);

  const onDismiss = useCallback(() => {
    if (onClose) onClose();
    else router.back();
  }, [onClose, router]);

  useDialog(panelRef, onDismiss);

  // Only ever opened by a tap, so there is nothing to render on the server.
  if (typeof document === "undefined") return null;

  // Straight into <body>: fight cards clip their corners, which would clip a
  // sheet opened from inside one and trap it under the floating buttons.
  return createPortal(
    <div
      // the fixed layer spans the whole screen (viewport-fit=cover), so the
      // top padding has to clear the notch / Dynamic Island itself - a flat
      // pt-10 left the panel tucked under the status bar
      className="animate-modal-backdrop fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/60 p-4 pt-[max(2.5rem,calc(env(safe-area-inset-top)+0.75rem))] pb-[max(1rem,env(safe-area-inset-bottom))] sm:items-center [-webkit-overflow-scrolling:touch]"
      onClick={onDismiss}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={label}
        tabIndex={-1}
        className="mat-panel animate-modal-panel relative flex max-h-[85vh] w-full max-w-lg flex-col gap-4 overflow-y-auto rounded-xl border p-5 outline-none [-webkit-overflow-scrolling:touch]"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Zavřít"
          className="absolute right-0 top-0 z-10 flex size-12 items-center justify-center bg-black text-white outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent"
        >
          <X className="size-5" />
        </button>
        {children}
      </div>
    </div>,
    document.body
  );
}
