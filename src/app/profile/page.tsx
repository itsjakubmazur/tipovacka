import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { ArrowRight } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { NicknameForm } from "@/components/profile/nickname-form";
import { BankAccountForm } from "@/components/profile/bank-account-form";
import { StartovneStats } from "@/components/profile/startovne-stats";
import { NemesisCard } from "@/components/profile/nemesis-card";
import { InstallAppGuide } from "@/components/profile/install-app-guide";
import { NotificationPreferences } from "@/components/profile/notification-preferences";
import { ChangePasswordForm } from "@/components/profile/change-password-form";
import { PushNotificationToggle } from "@/components/push/push-notification-toggle";
import { TipperPathCard } from "@/components/profile/tipper-path-card";
import { BadgeShelf } from "@/components/profile/badge-shelf";
import { ProfileHero } from "@/components/profile/profile-hero";

export default async function ProfilePage() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  const user = data.user;

  if (!user) {
    redirect("/login");
  }

  const [{ data: profile }, { data: bankRow }] = await Promise.all([
    supabase
      .from("profiles")
      .select("nickname, is_admin, notify_fight_results, notify_reminders, notify_card_updates, notify_comments")
      .eq("id", user.id)
      .single(),
    supabase.from("profile_bank_accounts").select("bank_account").eq("user_id", user.id).maybeSingle(),
  ]);

  const skeleton = <div className="mat-surface h-24 animate-pulse rounded-xl border" />;
  const link =
    "mat-surface mat-surface-interactive flex min-h-14 items-center justify-between gap-2 rounded-xl border px-4 text-sm font-semibold outline-none focus-visible:ring-2 focus-visible:ring-accent";

  return (
    <div className="flex flex-col gap-8 px-4 py-8">
      <Suspense fallback={<div className="h-28" />}>
        <ProfileHero userId={user.id} nickname={profile?.nickname ?? "Bez přezdívky"} isAdmin={profile?.is_admin ?? false} />
      </Suspense>

      {/* first what you have done, then how the app behaves */}
      <div className="flex flex-col gap-6 lg:grid lg:grid-cols-2 lg:items-start">
        <div className="flex flex-col gap-6">
          <TipperPathCard userId={user.id} />
          <div className="grid gap-2">
            <Link href={`/leaderboard/u/${user.id}`} className={link}>
              Moje statistiky
              <ArrowRight className="size-4 text-neutral-600 dark:text-neutral-400" />
            </Link>
            <Link href="/groups" className={link}>
              Mini-ligy
              <ArrowRight className="size-4 text-neutral-600 dark:text-neutral-400" />
            </Link>
            <Link href="/pravidla" className={link}>
              Jak se hraje
              <ArrowRight className="size-4 text-neutral-600 dark:text-neutral-400" />
            </Link>
          </div>
        </div>
        <div className="flex flex-col gap-6">
          <Suspense fallback={skeleton}>
            <NemesisCard userId={user.id} />
          </Suspense>
          <Suspense fallback={skeleton}>
            <StartovneStats userId={user.id} />
          </Suspense>
        </div>
      </div>

      <Suspense fallback={<div className="mat-surface h-96 animate-pulse rounded-xl border" />}>
        <BadgeShelf userId={user.id} />
      </Suspense>

      <section className="flex flex-col gap-4 border-t border-black/10 pt-8 dark:border-white/10">
        <div>
          <h2 className="display-type text-4xl leading-tight">Nastavení</h2>
          <p className="text-sm text-neutral-600 dark:text-neutral-400">{user.email}</p>
        </div>
        <div className="flex flex-col gap-6 lg:grid lg:grid-cols-2 lg:items-start">
          <div className="flex flex-col gap-6">
            <PushNotificationToggle userId={user.id} />
            <NotificationPreferences
              userId={user.id}
              initialPrefs={{
                notify_fight_results: profile?.notify_fight_results ?? true,
                notify_reminders: profile?.notify_reminders ?? true,
                notify_card_updates: profile?.notify_card_updates ?? true,
                notify_comments: profile?.notify_comments ?? true,
              }}
            />
            <InstallAppGuide />
          </div>
          <div className="flex flex-col gap-6">
            <NicknameForm userId={user.id} initialNickname={profile?.nickname ?? ""} />
            <BankAccountForm userId={user.id} initialAccount={bankRow?.bank_account ?? ""} />
            <ChangePasswordForm />
          </div>
        </div>
      </section>
    </div>
  );
}
