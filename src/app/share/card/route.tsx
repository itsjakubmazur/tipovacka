import { ImageResponse } from "next/og";
import type { NextRequest } from "next/server";
import { BELT_HEIGHT, BELT_WIDTH, beltDrawing } from "@/lib/belt-drawing";
import {
  BLACK,
  CardFooter,
  PosterTop,
  YELLOW,
  cutBox,
  fetchImageDataUri,
  fitDisplay,
  loadCardFonts,
  pointsWord,
  safeImageUrl,
  upper,
} from "@/lib/og-card";

export const runtime = "edge";

/** Square: fills a chat bubble, and the poster fits across it uncropped. */
const SIZE = 1080;

// Renders the shareable result card as a PNG. Param values come from the
// share link itself (friends-app trust model - no signing).
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const event = params.get("event") ?? "OKTAGON";
  const nick = params.get("nick") ?? "Tipér";
  const points = params.get("points") ?? "0";
  const rank = params.get("rank");
  const total = params.get("total");
  // Optional line for a special moment (perfect card, bold-pick upset, ...).
  // Free text from the share link, capped so it can't blow up the layout.
  const moment = params.get("moment")?.slice(0, 40) || null;
  const rawImageUrl = safeImageUrl(params.get("img"));
  const host = request.nextUrl.host;
  const won = rank === "1";

  const [imageUrl, fonts] = await Promise.all([
    rawImageUrl ? fetchImageDataUri(rawImageUrl) : null,
    loadCardFonts(`${event}${nick}${points}${moment ?? ""}${host}`),
  ]);

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          backgroundColor: BLACK,
          color: "#ffffff",
          fontFamily: "Geist",
        }}
      >
        <PosterTop src={imageUrl} label={event} width={SIZE} />

        <div
          style={{
            display: "flex",
            flex: 1,
            flexDirection: "column",
            justifyContent: "center",
            padding: "0 60px",
          }}
        >
          <div
            style={{
              display: "flex",
              fontFamily: "Anton",
              fontSize: fitDisplay(nick, SIZE - 120, 116),
              lineHeight: 1.3,
            }}
          >
            {upper(nick)}
          </div>
          <div style={{ display: "flex", gap: 24, fontSize: 34, color: "#d4d4d4" }}>
            <span>{event}</span>
            {moment && <span style={{ color: YELLOW }}>{moment}</span>}
          </div>
        </div>

        {/* the result, painted */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            margin: "0 30px",
            padding: "0 44px 0 34px",
            backgroundColor: YELLOW,
            color: BLACK,
            ...cutBox(SIZE - 60, 270, 34),
          }}
        >
          <div style={{ display: "flex", alignItems: "flex-end" }}>
            <span style={{ fontFamily: "Anton", fontSize: 230, lineHeight: 1 }}>{points}</span>
            <span style={{ fontSize: 44, lineHeight: 1, marginLeft: 18, paddingBottom: 40 }}>
              {pointsWord(Number(points))}
            </span>
          </div>
          {won && (
            <svg
              width={250}
              height={Math.round((250 * BELT_HEIGHT) / BELT_WIDTH)}
              viewBox={`0 0 ${BELT_WIDTH} ${BELT_HEIGHT}`}
            >
              {beltDrawing("card")}
            </svg>
          )}
          {rank && (
            <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end" }}>
              <span style={{ fontFamily: "Anton", fontSize: 88, lineHeight: 1.3 }}>
                {`${rank}. MÍSTO`}
              </span>
              {total && <span style={{ fontSize: 34 }}>{`z ${total}`}</span>}
            </div>
          )}
        </div>

        <CardFooter host={host} height={120} size={46} />
      </div>
    ),
    { width: SIZE, height: SIZE, fonts }
  );
}
