import Link from "next/link";
import { redirect } from "next/navigation";
import { Bell } from "lucide-react";
import { ChatThread } from "@/components/chat/chat-thread";
import { loadChat } from "@/lib/chat";
import { getBelt } from "@/lib/data/rivalry";
import type { Member } from "@/lib/mentions";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Kecárna" };

export default async function ChatPage() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) redirect("/login");
  const userId = data.user.id;

  const [messages, { data: members }, { data: profile }, belt] = await Promise.all([
    loadChat(supabase),
    supabase.from("profiles").select("id, nickname").not("nickname", "is", null).order("nickname"),
    supabase.from("profiles").select("is_admin").eq("id", userId).single(),
    getBelt().catch(() => null),
  ]);

  return (
    // Exactly the room between the top bar and the bottom one, so the line you
    // write into is always on screen. The negative margin takes back the space
    // every other page leaves under itself for the bottom bar.
    <div className="-mb-24 flex h-[calc(100dvh-7.5rem-env(safe-area-inset-top)-env(safe-area-inset-bottom))] min-h-80 flex-col md:mb-0 md:h-[calc(100dvh-3.5rem)] md:pb-4">
      <div className="mx-auto flex min-h-0 w-full max-w-3xl flex-1 flex-col">
        <div className="flex shrink-0 items-center justify-between gap-3 px-4 pb-1 pt-4">
          <h1 className="display-type text-4xl leading-[1.05] lg:text-6xl">Kecárna</h1>
          <Link href="/profile" className="flex min-h-11 items-center gap-2 text-sm font-medium">
            <Bell className="size-4" /> Upozornění
          </Link>
        </div>
        <ChatThread
          // white on the light page; the gala panel is white itself and keeps the grey
          className="[--bubble:var(--surface)] dark:[--bubble:var(--raised)]"
          userId={userId}
          isAdmin={profile?.is_admin ?? false}
          beltHolderId={belt?.holderId}
          // a failed read is retried by the thread itself
          initial={messages ? { messages, members: (members ?? []) as Member[] } : undefined}
        />
      </div>
    </div>
  );
}
