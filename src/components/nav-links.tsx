"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useLayoutEffect, useRef, useState } from "react";
import { MessageCircle, Trophy, Swords, User, ShieldCheck } from "lucide-react";
import { useChatUnread } from "@/lib/use-chat-unread";
import { cn } from "@/lib/utils";

const navItems = [
  { href: "/events", label: "Gala", icon: Swords },
  { href: "/leaderboard", label: "Žebříček", icon: Trophy },
  { href: "/kecarna", label: "Kecárna", icon: MessageCircle },
  { href: "/profile", label: "Profil", icon: User },
];

function isActive(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}

/** How many messages wait in the kecárna. */
function Unread({ userId, className }: { userId: string; className?: string }) {
  const unread = useChatUnread(userId);
  if (unread === 0) return null;
  return (
    <span
      className={cn(
        "inline-flex min-w-5 items-center justify-center bg-accent px-1 text-xs font-bold leading-5 text-black tabular-nums",
        className
      )}
    >
      {unread > 99 ? "99+" : unread}
      <span className="sr-only"> nových zpráv</span>
    </span>
  );
}

export function DesktopNav({ isAdmin, userId }: { isAdmin: boolean; userId: string }) {
  const pathname = usePathname();
  const items = isAdmin
    ? [...navItems, { href: "/admin", label: "Admin", icon: ShieldCheck }]
    : navItems;

  // A highlight that slides between items beats a static underline: you see
  // where you came from and where you landed. Measured rather than guessed,
  // because the labels are different widths.
  const listRef = useRef<HTMLElement>(null);
  const [pill, setPill] = useState<{ left: number; width: number } | null>(null);

  useLayoutEffect(() => {
    const active = listRef.current?.querySelector<HTMLElement>('[data-active="true"]');
    setPill(active ? { left: active.offsetLeft, width: active.offsetWidth } : null);
  }, [pathname, isAdmin]);

  return (
    <nav ref={listRef} className="relative hidden items-center gap-0.5 md:flex">
      {pill && (
        <span
          aria-hidden
          className="mat-accent absolute inset-y-0 rounded-full transition-[left,width] duration-300 ease-out motion-reduce:transition-none"
          style={{ left: pill.left, width: pill.width }}
        />
      )}
      {items.map((item) => {
        const active = isActive(pathname, item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            data-active={active}
            aria-current={active ? "page" : undefined}
            // These destinations are always mounted (the nav itself is
            // sticky/fixed), so prefetching them in full - not just Next's
            // default shell-only prefetch for dynamic routes - means the RSC
            // payload (now served from cache server-side) is usually already
            // in hand by the time you tap.
            prefetch={true}
            className={cn(
              "relative z-10 rounded-full px-3 py-1.5 text-sm font-medium transition-colors",
              active ? "text-black" : "text-white/70 hover:text-white"
            )}
          >
            {item.label}
            {item.href === "/kecarna" && !active && <Unread userId={userId} className="ml-1.5" />}
          </Link>
        );
      })}
    </nav>
  );
}

export function MobileNav({ isAdmin, userId }: { isAdmin: boolean; userId: string }) {
  const pathname = usePathname();
  const items = isAdmin
    ? [...navItems, { href: "/admin", label: "Admin", icon: ShieldCheck }]
    : navItems;

  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 flex bg-black pb-[env(safe-area-inset-bottom)] md:hidden">
      {items.map((item) => {
        const Icon = item.icon;
        const active = isActive(pathname, item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            prefetch={true}
            className={cn(
              "relative flex h-16 flex-1 flex-col items-center justify-center gap-1 text-xs font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent",
              active ? "text-black" : "text-neutral-300 active:text-white"
            )}
          >
            {active && <span aria-hidden className="cut animate-nav-pill absolute inset-x-1.5 inset-y-1.5 bg-accent [--c:9px]" />}
            <span className="relative">
              <Icon className="size-5 shrink-0" />
              {item.href === "/kecarna" && !active && <Unread userId={userId} className="absolute -top-2 left-3" />}
            </span>
            <span className="relative leading-4">{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
