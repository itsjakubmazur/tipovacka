"use client";

import { useState } from "react";
import QRCode from "qrcode";
import { Check, Copy, Share2 } from "lucide-react";
import { QrPayment } from "@/components/events/qr-payment";
import { Button } from "@/components/ui/button";
import { buildSpdString, czAccountToIban } from "@/lib/cz-payment";

/** A payment somebody is about to make: the QR code and the same thing in
 * words. Nearly everyone has this open on the very phone they pay from and
 * cannot scan their own screen, so the code can also be handed over as a
 * picture (banking apps read it from the gallery) and the account copied. */
export function PaymentDetails({
  account,
  amountCzk,
  message,
}: {
  account: string;
  amountCzk: number;
  message: string;
}) {
  const [copied, setCopied] = useState(false);
  const [failed, setFailed] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(account);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // no clipboard access: the number is right there to be typed in
    }
  }

  async function shareQr() {
    const iban = czAccountToIban(account);
    if (!iban) return;
    setFailed(false);
    try {
      const dataUrl = await QRCode.toDataURL(buildSpdString(iban, amountCzk, message), { margin: 4, width: 600 });
      const bytes = Uint8Array.from(atob(dataUrl.split(",")[1]), (c) => c.charCodeAt(0));
      const file = new File([bytes], "qr-platba.png", { type: "image/png" });
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file] });
        return;
      }
      const link = document.createElement("a");
      link.href = dataUrl;
      link.download = file.name;
      link.click();
    } catch (error) {
      // closing the share sheet is not a failure
      if ((error as Error).name !== "AbortError") setFailed(true);
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-4">
        <QrPayment account={account} amountCzk={amountCzk} message={message} size={128} />
        <dl className="min-w-0 flex-1 text-sm">
          <dt className="text-xs text-neutral-600 dark:text-neutral-400">Částka</dt>
          <dd className="display-type text-3xl leading-tight">{amountCzk} Kč</dd>
          <dt className="mt-1 text-xs text-neutral-600 dark:text-neutral-400">Účet</dt>
          <dd className="break-all font-semibold tabular-nums">{account}</dd>
          <dt className="mt-1 text-xs text-neutral-600 dark:text-neutral-400">Zpráva</dt>
          <dd className="break-words">{message}</dd>
        </dl>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Button type="button" variant="outline" className="h-11 px-2" onClick={shareQr}>
          <Share2 />
          Uložit QR
        </Button>
        <Button type="button" variant="outline" className="h-11 px-2" onClick={copy}>
          {copied ? <Check /> : <Copy />}
          {copied ? "Zkopírováno" : "Kopírovat účet"}
        </Button>
      </div>
      {failed && <p className="text-sm text-red-700 dark:text-red-300">QR se nepodařilo uložit, zkus snímek obrazovky.</p>}
    </div>
  );
}
