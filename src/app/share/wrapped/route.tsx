import { ImageResponse } from "next/og";
import type { NextRequest } from "next/server";
import {
  BLACK,
  CardFooter,
  MUTED,
  Mark,
  POSTER_RATIO,
  RAISED,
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

/** Portrait, because this card exists to be posted into a story or a group
 * chat - landscape was the wrong shape for both. */
const WIDTH = 1080;
const HEIGHT = 1920;
/** Enough posters for a wall, few enough that inlining them as data URIs
 * doesn't blow up the edge function. */
const MAX_POSTERS = 6;
/** Phones lay their own buttons over the top and bottom of a story, so the
 * wall of posters takes the top and nothing important sits lower than this. */
const WALL_HEIGHT = 620;
const WALL_TILT = -10;

/** The posters are 1920px wide and decoding them is what makes this card slow,
 * so the wall takes the size next/image already keeps - the original only if
 * that fails. */
async function fetchTile(url: string, origin: string): Promise<string | null> {
  const small = `${origin}/_next/image?url=${encodeURIComponent(url)}&w=640&q=75`;
  return (await fetchImageDataUri(small)) ?? fetchImageDataUri(url);
}

/** Whether any of a tile is left in the wall once the wall is tilted: turn its
 * corners the same way and see if their box still touches the picture. */
function isInWall(left: number, top: number, width: number, height: number): boolean {
  const angle = (WALL_TILT * Math.PI) / 180;
  const turned = [
    [left, top],
    [left + width, top],
    [left, top + height],
    [left + width, top + height],
  ].map(([x, y]) => {
    const dx = x - WIDTH / 2;
    const dy = y - WALL_HEIGHT / 2;
    return [
      WIDTH / 2 + dx * Math.cos(angle) - dy * Math.sin(angle),
      WALL_HEIGHT / 2 + dx * Math.sin(angle) + dy * Math.cos(angle),
    ];
  });
  const xs = turned.map(([x]) => x);
  const ys = turned.map(([, y]) => y);
  return Math.max(...xs) > 0 && Math.min(...xs) < WIDTH && Math.max(...ys) > 0 && Math.min(...ys) < WALL_HEIGHT;
}

// Season-recap ("Wrapped") share card. Param values come from the share
// link itself - same friends-app trust model as /share/card.
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const season = params.get("season") ?? String(new Date().getFullYear());
  const nick = params.get("nick") ?? "Tipér";
  const points = params.get("points") ?? "0";
  const rank = params.get("rank");
  const total = params.get("total");
  const wins = params.get("wins");
  const accuracy = params.get("acc");
  const best = params.get("best");
  const balance = params.get("balance");
  const typeName = params.get("type");
  const typeCode = params.get("code");
  const host = request.nextUrl.host;

  const facts = [
    typeName ? ["Tipérský typ", typeCode ? `${typeName} (${typeCode})` : typeName] : null,
    wins && Number(wins) > 0 ? ["Král večera", `${wins}×`] : null,
    accuracy ? ["Úspěšnost", `${accuracy} %`] : null,
    best ? ["Nejlepší večer", best] : null,
    balance ? ["Startovné", `${Number(balance) >= 0 ? "+" : ""}${balance} Kč`] : null,
  ].filter((fact): fact is [string, string] => fact !== null);

  // Only OKTAGON's own asset host, and only what actually loads - a slow or
  // missing poster costs the wall a tile, not the whole card.
  const posterUrls = params
    .getAll("poster")
    .map(safeImageUrl)
    .filter((url): url is string => url !== null)
    .slice(0, MAX_POSTERS);
  const [loaded, fonts] = await Promise.all([
    Promise.all(posterUrls.map((url) => fetchTile(url, request.nextUrl.origin))),
    loadCardFonts(`${season}${nick}${points}${host}${facts.flat().join("")}`),
  ]);
  const posters = loaded.filter((uri): uri is string => uri !== null);

  // Laid out by hand: Satori's wrapping is shaky, absolutely placed images are
  // predictable. Rows are shifted like bricks and tilted along the logo's own
  // slant, big enough to run off every edge.
  const tileWidth = 620;
  const tileHeight = Math.round(tileWidth * POSTER_RATIO);
  const tiles: { src: string; left: number; top: number }[] = [];
  if (posters.length > 0) {
    for (let row = 0; row < 6; row += 1) {
      for (let col = 0; col < 3; col += 1) {
        const left = col * (tileWidth + 14) - (row % 2) * 310 - 160;
        const top = row * (tileHeight + 14) - 330;
        if (!isInWall(left, top, tileWidth, tileHeight)) continue;
        tiles.push({ src: posters[(row * 2 + col) % posters.length], left, top });
      }
    }
  }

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
        {/* the season's own posters, cut off along the slant */}
        <div
          style={{
            position: "relative",
            display: "flex",
            width: WIDTH,
            height: WALL_HEIGHT,
            overflow: "hidden",
            backgroundColor: RAISED,
            clipPath: `polygon(0px 0px, ${WIDTH}px 0px, ${WIDTH}px ${WALL_HEIGHT - 190}px, 0px ${WALL_HEIGHT}px)`,
          }}
        >
          {tiles.length > 0 ? (
            <div
              style={{
                position: "absolute",
                left: 0,
                top: 0,
                width: WIDTH,
                height: WALL_HEIGHT,
                display: "flex",
                transform: `rotate(${WALL_TILT}deg)`,
              }}
            >
              {tiles.map((tile, i) => (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  key={i}
                  src={tile.src}
                  alt=""
                  width={tileWidth}
                  height={tileHeight}
                  style={{ position: "absolute", left: tile.left, top: tile.top, objectFit: "cover" }}
                />
              ))}
            </div>
          ) : (
            <div style={{ position: "absolute", display: "flex", left: 240, top: -60 }}>
              <Mark size={600} color="#2a2a2a" />
            </div>
          )}
        </div>

        <div
          style={{
            display: "flex",
            flex: 1,
            flexDirection: "column",
            padding: "0 60px",
          }}
        >
          <div style={{ display: "flex", fontSize: 44, color: YELLOW }}>{`Sezóna ${season}`}</div>
          <div
            style={{
              display: "flex",
              fontFamily: "Anton",
              fontSize: fitDisplay(nick, WIDTH - 120, 170),
              lineHeight: 1.3,
            }}
          >
            {upper(nick)}
          </div>

          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              marginTop: 20,
              padding: "0 44px 0 34px",
              backgroundColor: YELLOW,
              color: BLACK,
              ...cutBox(WIDTH - 120, 290, 34),
            }}
          >
            <div style={{ display: "flex", alignItems: "flex-end" }}>
              <span
                style={{ fontFamily: "Anton", fontSize: points.length > 3 ? 200 : 240, lineHeight: 1 }}
              >
                {points}
              </span>
              <span style={{ fontSize: 44, lineHeight: 1, marginLeft: 18, paddingBottom: 42 }}>
                {pointsWord(Number(points))}
              </span>
            </div>
            {rank && (
              <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end" }}>
                <span style={{ fontFamily: "Anton", fontSize: 88, lineHeight: 1.3 }}>
                  {`${rank}. MÍSTO`}
                </span>
                {total && <span style={{ fontSize: 34 }}>{`z ${total}`}</span>}
              </div>
            )}
          </div>

          <div style={{ display: "flex", flexDirection: "column", marginTop: 26 }}>
            {facts.map(([label, value], i) => (
              <div
                key={label}
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  height: 88,
                  borderTop: i === 0 ? "none" : "2px solid #333333",
                  fontSize: 36,
                }}
              >
                <span style={{ color: MUTED }}>{label}</span>
                <span>{value}</span>
              </div>
            ))}
          </div>
        </div>

        <CardFooter host={host} height={190} size={54} />
      </div>
    ),
    { width: WIDTH, height: HEIGHT, fonts }
  );
}
