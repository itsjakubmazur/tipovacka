import { ImageResponse } from "next/og";
import type { NextRequest } from "next/server";
import { BELT_HEIGHT, BELT_WIDTH, beltDrawing } from "@/lib/belt-drawing";
import {
  BLACK,
  CardFooter,
  PosterTop,
  RAISED,
  YELLOW,
  cutBox,
  fetchImageDataUri,
  fitDisplay,
  loadCardFonts,
  safeImageUrl,
  upper,
} from "@/lib/og-card";

export const runtime = "edge";

const SIZE = 1080;

// Renders the top three of an event as a PNG, billed the way the app does it:
// the winner on yellow with the belt, the other two underneath. Params:
// event, img, n1/p1, n2/p2, n3/p3 (nickname/points per rank).
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const event = params.get("event") ?? "OKTAGON";
  const rawImageUrl = safeImageUrl(params.get("img"));
  const host = request.nextUrl.host;

  const places = [1, 2, 3]
    .map((rank) => ({
      rank,
      nick: params.get(`n${rank}`),
      points: params.get(`p${rank}`),
    }))
    .filter((p): p is { rank: number; nick: string; points: string } => !!p.nick && p.points != null);
  const winner = places.find((p) => p.rank === 1);
  const others = places.filter((p) => p.rank !== 1);

  const [imageUrl, fonts] = await Promise.all([
    rawImageUrl ? fetchImageDataUri(rawImageUrl) : null,
    loadCardFonts(`${event}${host}${places.map((p) => p.nick + p.points).join("")}`),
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
            gap: 12,
            padding: "12px 30px 0",
          }}
        >
          {winner && (
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                justifyContent: "space-between",
                padding: "26px 40px 14px",
                backgroundColor: YELLOW,
                color: BLACK,
                ...cutBox(SIZE - 60, 352, 34),
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between" }}>
                <span style={{ fontSize: 34 }}>{imageUrl ? `Vítěz ${event}` : "Vítěz"}</span>
                <svg
                  width={320}
                  height={Math.round((320 * BELT_HEIGHT) / BELT_WIDTH)}
                  viewBox={`0 0 ${BELT_WIDTH} ${BELT_HEIGHT}`}
                >
                  {beltDrawing("podium")}
                </svg>
              </div>
              <div
                style={{
                  display: "flex",
                  alignItems: "flex-end",
                  justifyContent: "space-between",
                  fontFamily: "Anton",
                  lineHeight: 1.3,
                }}
              >
                <span style={{ fontSize: fitDisplay(winner.nick, 680, 124) }}>{upper(winner.nick)}</span>
                <span style={{ fontSize: 124 }}>{winner.points}</span>
              </div>
            </div>
          )}
          {others.length > 0 && (
            <div style={{ display: "flex", gap: 12 }}>
              {others.map((place) => (
                <div
                  key={place.rank}
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    padding: "18px 30px 0",
                    backgroundColor: RAISED,
                    ...cutBox((SIZE - 72) / 2, 150, 24),
                  }}
                >
                  <span style={{ fontSize: 26, color: "#d4d4d4" }}>{`${place.rank}. místo`}</span>
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      height: 84,
                      fontFamily: "Anton",
                      lineHeight: 1.3,
                    }}
                  >
                    <span style={{ fontSize: fitDisplay(place.nick, 330, 60) }}>{upper(place.nick)}</span>
                    <span style={{ fontSize: 60 }}>{place.points}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <CardFooter host={host} height={104} size={44} />
      </div>
    ),
    { width: SIZE, height: SIZE, fonts }
  );
}
