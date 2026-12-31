import Image from "next/image";
import { displayWidth } from "@/lib/display-width";
import { splitName } from "@/lib/fighter-name";
import { cn } from "@/lib/utils";
import type { Fighter } from "@/lib/types";

export type StageFighter = Pick<
  Fighter,
  "name" | "nickname" | "photo_url" | "fight_card_photo_url" | "flag_code" | "nationality"
>;

/** The entrance: a surname as wide as the page and the man himself standing in
 * front of it. The head covers only the lower half of the letters, so the name
 * still reads. Everything is sized from the box's own width. */
export function FighterStage({
  fighter,
  as: Heading = "h2",
  eager,
  className,
}: {
  fighter: StageFighter;
  as?: "h1" | "h2" | "p";
  eager?: boolean;
  className?: string;
}) {
  const { first, last } = splitName(fighter.name);
  // the tight head crop is a 150px square - it would be a blur at this size
  const photo = fighter.photo_url;
  const size = `min(${(92 / displayWidth(last)).toFixed(2)}cqi, 46cqi, 15rem)`;
  // a háček or čárka needs the room the line above would take
  const accented = last.normalize("NFD") !== last;

  return (
    <div className={cn("fight fighter-stage relative isolate overflow-hidden", className)}>
      <div aria-hidden className="corner corner-a" />
      <div aria-hidden className="corner corner-b" />
      <div className="relative flex flex-col items-center" style={{ "--name": size } as React.CSSProperties}>
        <Heading className="flex w-full flex-col items-center">
          <span className="flex max-w-full items-center gap-2 px-14 pt-4 text-sm font-medium">
            {fighter.flag_code && (
              <Image
                src={`https://flagcdn.com/h20/${fighter.flag_code}.png`}
                alt=""
                width={20}
                height={14}
                unoptimized
                className="h-3.5 w-auto shrink-0"
              />
            )}
            <span className="truncate">
              {first}
              {fighter.nickname && <span className="text-neutral-600 dark:text-neutral-300">{` „${fighter.nickname}“`}</span>}
            </span>
          </span>
          <span className="stage-name display-type whitespace-nowrap leading-[1.28]" style={{ fontSize: "var(--name)", marginTop: accented ? "0.12em" : undefined }}>
            {last}
          </span>
        </Heading>
        {photo ? (
          <div className="stage-figure relative w-full" style={{ marginTop: "calc(var(--name) * -0.62)", height: "min(92cqi, 29rem)" }}>
            <Image
              src={photo}
              alt=""
              width={640}
              height={960}
              sizes="(min-width: 640px) 480px, 80vw"
              loading={eager ? "eager" : undefined}
              fetchPriority={eager ? "high" : undefined}
              // cropped at the waist
              className="absolute left-1/2 top-0 h-[122%] w-auto max-w-none -translate-x-1/2 object-contain object-top"
            />
          </div>
        ) : (
          <div className="h-4" />
        )}
      </div>
    </div>
  );
}
