"use client";

import { useCallback, useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { Modal } from "@/components/modal";
import { Button } from "@/components/ui/button";

const HIDDEN_KEY = "startovne-predem-hidden";
/** sessionStorage: gone when the app is closed, so it asks again next launch */
const SEEN_KEY = "startovne-predem-seen";

const STEPS = [
  {
    title: "Pošli startovné",
    text: "Částku i QR platbu najdeš u galavečera.",
  },
  { title: "Odklikni „Zaplatil/a jsem“", text: "Věříme si, tipování se hned odemkne." },
  { title: "Vyhraj bank", text: "Kdo skončí první, dostane po galavečeru všechno na účet." },
];

/** What changed about startovné, on every launch until told to stop. */
export function StartovneAnnouncement() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const elsewhere = ["/wrapped", "/admin", "/auth", "/login"].some((path) => pathname.startsWith(path));

  useEffect(() => {
    if (elsewhere) return;
    try {
      if (localStorage.getItem(HIDDEN_KEY) || sessionStorage.getItem(SEEN_KEY)) return;
    } catch {
      return; // nowhere to remember the answer, so it would never go away
    }
    // after the splash screen, and after the belt ceremony if there is one
    const timer = setInterval(() => {
      if (document.querySelector('[aria-modal="true"]')) return;
      clearInterval(timer);
      sessionStorage.setItem(SEEN_KEY, "1");
      setOpen(true);
    }, 1700);
    return () => clearInterval(timer);
  }, [elsewhere]);

  const close = useCallback(() => setOpen(false), []);
  function hideForGood() {
    localStorage.setItem(HIDDEN_KEY, "1");
    setOpen(false);
  }

  if (!open) return null;
  return (
    <Modal onClose={close} label="Startovné se platí předem">
      <div className="pr-10">
        <h2 className="display-type text-4xl leading-tight">Startovné se platí předem</h2>
        <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-300">
          Už žádné upomínání po galavečeru. Kdo nezaplatí, netipuje.
        </p>
      </div>
      <ol className="divide-y divide-line border-y border-line">
        {STEPS.map((step, i) => (
          <li key={step.title} className="flex gap-4 py-3">
            <span aria-hidden className="display-type w-6 shrink-0 text-3xl leading-none">
              {i + 1}
            </span>
            <div className="min-w-0">
              <p className="font-semibold">{step.title}</p>
              <p className="text-sm text-neutral-600 dark:text-neutral-300">{step.text}</p>
            </div>
          </li>
        ))}
      </ol>
      <div className="flex flex-col gap-2">
        <Button type="button" variant="accent" size="lg" onClick={close}>
          Rozumím
        </Button>
        <Button type="button" variant="outline" className="h-11" onClick={hideForGood}>
          Již nezobrazovat
        </Button>
      </div>
    </Modal>
  );
}
