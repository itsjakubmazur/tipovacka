"use client";

import { useState } from "react";
import { Plus, X } from "lucide-react";
import { Modal } from "@/components/modal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

// the same limits as in the database
const MAX_OPTIONS = 10;
const MAX_QUESTION = 140;
const MAX_OPTION = 60;

/** An admin writes a poll; it gets pinned the moment it is saved. */
export function PollForm({
  replaces,
  onCreate,
  onClose,
}: {
  /** another poll is pinned now and will make way */
  replaces: boolean;
  onCreate: (question: string, options: string[]) => Promise<boolean>;
  onClose: () => void;
}) {
  const [question, setQuestion] = useState("");
  const [options, setOptions] = useState(["", ""]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const filled = options.map((o) => o.trim()).filter(Boolean);
    if (!question.trim()) return setError("Napiš otázku.");
    if (filled.length < 2) return setError("Vyplň aspoň dvě možnosti.");
    if (new Set(filled.map((o) => o.toLowerCase())).size < filled.length) return setError("Dvě možnosti jsou stejné.");
    setError(null);
    setSaving(true);
    if (await onCreate(question.trim(), filled)) return onClose();
    setSaving(false);
    setError("Anketu se nepodařilo uložit, zkus to znovu.");
  }

  return (
    <Modal onClose={onClose} label="Nová anketa">
      <form onSubmit={submit} className="flex flex-col gap-4">
        <div className="pr-10">
          <h2 className="display-type text-3xl leading-tight">Nová anketa</h2>
          <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-300">
            {replaces
              ? "Nahradí anketu, která je připnutá teď. Partě přijde upozornění."
              : "Připne se nahoru do kecárny a partě přijde upozornění."}
          </p>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="poll-question">Otázka</Label>
          <Input
            id="poll-question"
            value={question}
            maxLength={MAX_QUESTION}
            onChange={(e) => setQuestion(e.target.value)}
          />
        </div>
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1.5 text-sm font-medium">Možnosti</legend>
          {options.map((option, i) => (
            <div key={i} className="flex items-center gap-1">
              <Input
                aria-label={`Možnost ${i + 1}`}
                placeholder={`Možnost ${i + 1}`}
                value={option}
                maxLength={MAX_OPTION}
                onChange={(e) => setOptions(options.map((o, j) => (j === i ? e.target.value : o)))}
              />
              {options.length > 2 && (
                <button
                  type="button"
                  aria-label={`Odebrat možnost ${i + 1}`}
                  onClick={() => setOptions(options.filter((_, j) => j !== i))}
                  className="flex size-11 shrink-0 items-center justify-center outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent"
                >
                  <X className="size-4" />
                </button>
              )}
            </div>
          ))}
          {options.length < MAX_OPTIONS && (
            <Button type="button" variant="outline" className="h-11" onClick={() => setOptions([...options, ""])}>
              <Plus /> Přidat možnost
            </Button>
          )}
        </fieldset>
        {error && <p role="alert" className="text-sm text-red-700 dark:text-red-300">{error}</p>}
        <Button type="submit" variant="accent" size="lg" disabled={saving}>
          {saving ? "Ukládám…" : "Připnout anketu"}
        </Button>
      </form>
    </Modal>
  );
}
