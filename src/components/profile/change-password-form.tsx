"use client";

import { useState } from "react";
import { Check, ChevronDown } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Reveal } from "@/components/ui/reveal";

export function ChangePasswordForm() {
  const supabase = createClient();

  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSaved(false);
    if (password.length < 6) {
      setError("Heslo musí mít aspoň 6 znaků.");
      return;
    }
    if (password !== confirm) {
      setError("Hesla se neshodují.");
      return;
    }
    setSaving(true);
    const { error } = await supabase.auth.updateUser({ password });
    setSaving(false);
    if (error) {
      setError("Změna se nepodařila. Zkus se odhlásit a přihlásit znovu.");
      return;
    }
    setSaved(true);
    setPassword("");
    setConfirm("");
  }

  return (
    <div className="mat-surface flex flex-col gap-3 rounded-xl border p-4">
      {/* Not wrapped in <Section>: this toggle already carries the section's
          heading weight (matches SectionHeading's text-lg font-semibold), so
          the row reads as a section title in the same scan rhythm as the
          cards around it, without stacking a second "Heslo" title above a
          disclosure that already says "Změnit heslo". */}
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex items-center justify-between text-lg font-semibold"
      >
        Změnit heslo
        <ChevronDown
          className={`size-4 text-neutral-500 dark:text-neutral-400 transition-transform duration-500 ease-out motion-reduce:transition-none ${open ? "rotate-180" : ""}`}
        />
      </button>

      <Reveal open={open}>
        <form onSubmit={handleSubmit} className="flex max-w-sm flex-col gap-3">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="new-password">Nové heslo</Label>
            <Input
              id="new-password"
              type="password"
              autoComplete="new-password"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                setSaved(false);
              }}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="confirm-new-password">Nové heslo znovu</Label>
            <Input
              id="confirm-new-password"
              type="password"
              autoComplete="new-password"
              value={confirm}
              onChange={(e) => {
                setConfirm(e.target.value);
                setSaved(false);
              }}
            />
          </div>
          {error && <p className="text-sm text-red-600">{error}</p>}
          {saved && (
            <p className="flex items-center gap-1 text-sm text-green-600 dark:text-green-400">
              <Check className="size-4" />
              Heslo změněno.
            </p>
          )}
          <Button type="submit" variant="accent" disabled={saving} className="self-start">
            {saving ? "Ukládám…" : "Uložit heslo"}
          </Button>
        </form>
      </Reveal>
    </div>
  );
}
