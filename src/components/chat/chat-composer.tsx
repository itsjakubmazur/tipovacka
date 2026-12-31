"use client";

import { useState, type ReactNode, type RefObject } from "react";
import { flushSync } from "react-dom";
import { suggestMentions, type Member } from "@/lib/mentions";

const MAX_LENGTH = 500;
const MAX_SUGGESTIONS = 5;

/** The line you write into. Typing @ offers the party. */
export function ChatComposer({
  inputRef,
  members,
  onSend,
  before,
  sendIcon,
}: {
  inputRef: RefObject<HTMLInputElement | null>;
  members: Member[];
  onSend: (body: string) => Promise<void>;
  before: ReactNode;
  sendIcon: ReactNode;
}) {
  const [body, setBody] = useState("");
  const [caret, setCaret] = useState(0);
  const [sending, setSending] = useState(false);

  const found = suggestMentions(body.slice(0, caret), members);
  const typed = found ? body.slice(found.from + 1, caret) : "";
  // once the nickname is written out there is nothing left to offer
  const suggestion = found?.members.some((m) => m.nickname.toLowerCase() === typed.toLowerCase()) ? null : found;

  function pick(member: Member) {
    if (!suggestion) return;
    const start = `${body.slice(0, suggestion.from)}@${member.nickname} `;
    const next = (start + body.slice(caret).trimStart()).slice(0, MAX_LENGTH);
    // Into the page right now, not on the next frame: by then the next letters
    // may be typed, and moving the caret back would shuffle them.
    flushSync(() => {
      setBody(next);
      setCaret(start.length);
    });
    inputRef.current?.focus();
    inputRef.current?.setSelectionRange(start.length, start.length);
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const text = body.trim();
    if (!text || sending) return;
    // cleared up front: the message is either sent or queued, never lost
    setBody("");
    setCaret(0);
    setSending(true);
    await onSend(text);
    setSending(false);
  }

  return (
    <form onSubmit={submit} className="shrink-0 border-t border-line pb-[var(--composer-bottom,0px)]">
      {suggestion && (
        <ul aria-label="Koho zmínit" className="bg-raised">
          {suggestion.members.slice(0, MAX_SUGGESTIONS).map((member) => (
            <li key={member.id}>
              <button
                type="button"
                // keeps the keyboard up on a phone
                onPointerDown={(e) => e.preventDefault()}
                onClick={() => pick(member)}
                className="flex min-h-11 w-full items-center px-4 text-left text-sm font-semibold outline-none hover:bg-black/5 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent dark:hover:bg-white/5"
              >
                {member.nickname}
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="flex items-center gap-1 p-2">
        {before}
        <input
          ref={inputRef}
          data-composer
          value={body}
          onChange={(e) => {
            setBody(e.target.value.slice(0, MAX_LENGTH));
            setCaret(e.target.selectionStart ?? e.target.value.length);
          }}
          onSelect={(e) => setCaret(e.currentTarget.selectionStart ?? 0)}
          onKeyDown={(e) => {
            const first = suggestion?.members[0];
            if (!first || !typed || e.nativeEvent.isComposing) return;
            if (e.key !== "Enter" && e.key !== "Tab") return;
            e.preventDefault();
            pick(first);
          }}
          placeholder="Napiš partě, @ někoho zmíní"
          aria-label="Zpráva"
          autoComplete="off"
          enterKeyHint="send"
          // 16px minimum: anything smaller makes iOS Safari zoom the whole
          // page in when the field takes focus
          className="mat-field h-11 min-w-0 flex-1 border px-3 text-base outline-none placeholder:text-neutral-500 focus-visible:border-accent dark:placeholder:text-neutral-400"
        />
        <button
          type="submit"
          disabled={sending || !body.trim()}
          aria-label="Odeslat"
          className="mat-accent flex size-11 shrink-0 items-center justify-center outline-none transition-transform focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-black active:scale-95 disabled:opacity-40"
        >
          {sendIcon}
        </button>
      </div>
    </form>
  );
}
