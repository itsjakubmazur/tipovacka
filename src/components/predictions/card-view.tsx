"use client";

import { createContext, useContext, useState } from "react";
import { ChevronsDownUp, ChevronsUpDown } from "lucide-react";
import { setCardView } from "@/app/events/actions";

const CardView = createContext<{ full: boolean; toggle: () => void }>({ full: false, toggle: () => {} });

export const useCardView = () => useContext(CardView);

/** Holds whether a graded gala shows its fights as lines or as full cards. */
export function CardViewProvider({ initialFull, children }: { initialFull: boolean; children: React.ReactNode }) {
  const [full, setFull] = useState(initialFull);

  function toggle() {
    setFull(!full);
    // no signal: the page still switches, it just won't be remembered
    setCardView(!full).catch(() => {});
  }

  return <CardView value={{ full, toggle }}>{children}</CardView>;
}

export function CardViewToggle() {
  const { full, toggle } = useCardView();
  const Icon = full ? ChevronsDownUp : ChevronsUpDown;
  return (
    <button
      type="button"
      onClick={toggle}
      className="hit-area ml-auto flex shrink-0 items-center gap-1.5 text-sm font-semibold text-neutral-600 outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-accent dark:text-neutral-300"
    >
      <Icon className="size-4" aria-hidden />
      {full ? "Sbalit vše" : "Rozbalit vše"}
    </button>
  );
}
