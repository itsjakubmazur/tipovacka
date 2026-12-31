"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { parseCzechAccount } from "@/lib/cz-payment";

/** How much startovné is and the one account everybody sends it to. */
export function StartovneSettingsCard() {
  const router = useRouter();
  const [account, setAccount] = useState("");
  const [amount, setAmount] = useState("");
  const [loaded, setLoaded] = useState(false);
  const [status, setStatus] = useState<"saving" | "saved" | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const supabase = createClient();
    Promise.all([supabase.rpc("startovne_account"), supabase.rpc("startovne_czk")]).then(([acc, czk]) => {
      if (cancelled) return;
      // saving over values that never loaded would wipe them, so it stays shut
      if (acc.error || czk.error) return setError("Nastavení se nepodařilo načíst, obnov stránku.");
      setAccount((acc.data as string | null) ?? "");
      setAmount(String(czk.data));
      setLoaded(true);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  function edit(set: (value: string) => void) {
    return (e: React.ChangeEvent<HTMLInputElement>) => {
      set(e.target.value);
      setStatus(null);
      setError(null);
    };
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const czk = Number(amount);
    if (!Number.isInteger(czk) || czk < 1 || czk > 10000) return setError("Částka musí být celé číslo od 1 do 10 000.");
    if (!parseCzechAccount(account)) return setError("Číslo účtu nesedí, čekám třeba 19-2000145399/0800.");
    setError(null);
    setStatus("saving");
    const { error } = await createClient().rpc("admin_set_startovne", { new_account: account.trim(), new_czk: czk });
    setStatus(error ? null : "saved");
    if (error) setError("Uložení se nepodařilo.");
    else router.refresh();
  }

  return (
    <form onSubmit={save} noValidate className="mat-surface flex flex-col gap-3 rounded-xl border p-4">
      <div>
        <p className="text-sm font-semibold">Startovné</p>
        <p className="mt-1 text-xs text-neutral-600 dark:text-neutral-400">
          Nová částka platí pro galavečery, kde ještě nikdo nezaplatil. Účet uvidí každý přihlášený hráč.
        </p>
      </div>
      <div className="grid grid-cols-[6rem_minmax(0,1fr)] gap-3">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="startovne-czk">Částka v Kč</Label>
          <Input id="startovne-czk" inputMode="numeric" value={amount} disabled={!loaded} onChange={edit(setAmount)} />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="startovne-account">Účet</Label>
          <Input
            id="startovne-account"
            value={account}
            disabled={!loaded}
            placeholder="19-2000145399/0800"
            onChange={edit(setAccount)}
          />
        </div>
      </div>
      {error && <p role="alert" className="text-sm text-red-700 dark:text-red-300">{error}</p>}
      <Button type="submit" variant="accent" className="h-11" disabled={!loaded || status === "saving"}>
        {status === "saving" ? "Ukládám…" : status === "saved" ? "Uloženo" : "Uložit"}
      </Button>
    </form>
  );
}
