import { CalendarCheck, Crosshair, Crown, Dices, Flame, Ghost, Rocket, Swords, Target, Trophy, type LucideIcon } from "lucide-react";

const ICONS: Record<string, LucideIcon> = {
  king: Crown,
  perfect: Trophy,
  streak: Flame,
  sharp: Target,
  sniper: Crosshair,
  loyal: CalendarCheck,
  brave: Dices,
  "bold-underdog": Rocket,
  "main-event": Swords,
  solo: Ghost,
};

/** The sign of one season badge, the same wherever the badge shows up. */
export function BadgeIcon({ badge, className }: { badge: string; className?: string }) {
  const Icon = ICONS[badge] ?? Trophy;
  return <Icon aria-hidden className={className} />;
}
