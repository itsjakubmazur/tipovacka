/** Shared building blocks for the generated pictures (result, podium, season
 * recap), rendered by Satori in the edge runtime.
 *
 * Same world as the app: flat black and yellow, Anton for names and numbers,
 * cut corners, and the gala's own poster sharp and whole, never under text. */
import { MARK, WORDMARK } from "@/lib/logo";

export const YELLOW = "#FFD400";
export const BLACK = "#000000";
export const RAISED = "#1b1b1b";
export const MUTED = "#a3a3a3";

/** OKTAGON's covers are all 1920×800 */
export const POSTER_RATIO = 800 / 1920;

export function Mark({ size, color }: { size: number; color: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100">
      <path d={MARK} fill={color} />
    </svg>
  );
}

export function Lettering({ height }: { height: number }) {
  const { width, height: box, white, accent, mark } = WORDMARK;
  return (
    <svg width={Math.round((height * width) / box)} height={height} viewBox={`0 0 ${width} ${box}`}>
      <path d={white} fill="#ffffff" />
      <path
        d={MARK}
        transform={`translate(${mark.x} ${mark.y}) scale(${mark.scale})`}
        fill="#ffffff"
      />
      <path d={accent} fill={YELLOW} />
    </svg>
  );
}

/** A box with the app's cut corners. In plain pixels, because Satori does not
 * understand calc() inside a polygon. */
export function cutBox(width: number, height: number, c: number) {
  const points = [
    [c, 0],
    [width - c, 0],
    [width, c],
    [width, height - c],
    [width - c, height],
    [c, height],
    [0, height - c],
    [0, c],
  ];
  return {
    width,
    height,
    clipPath: `polygon(${points.map(([x, y]) => `${x}px ${y}px`).join(", ")})`,
  };
}

/** Largest Anton size at which the text still fits on one line - Satori can
 * neither measure nor shrink. Capitals average just under half an em. */
export function fitDisplay(text: string, maxWidth: number, maxSize: number): number {
  return Math.min(maxSize, Math.floor(maxWidth / (Math.max(text.length, 1) * 0.5)));
}

export const upper = (text: string) => text.toLocaleUpperCase("cs");

/** Top of the square pictures: the whole poster, or the label set large next
 * to the mark when there is none (a season, a gala without a cover). */
export function PosterTop({
  src,
  label,
  width,
}: {
  src: string | null;
  label: string;
  width: number;
}) {
  const height = Math.round(width * POSTER_RATIO);
  if (src) {
    return (
      /* eslint-disable-next-line @next/next/no-img-element */
      <img src={src} alt="" width={width} height={height} style={{ objectFit: "cover" }} />
    );
  }
  return (
    <div
      style={{
        display: "flex",
        position: "relative",
        alignItems: "center",
        width,
        height,
        padding: "0 60px",
        backgroundColor: RAISED,
        overflow: "hidden",
      }}
    >
      <div style={{ position: "absolute", display: "flex", right: -90, top: -75 }}>
        <Mark size={600} color="#2a2a2a" />
      </div>
      <div
        style={{
          display: "flex",
          fontFamily: "Anton",
          fontSize: fitDisplay(label, width - 120, 170),
          lineHeight: 1.3,
          color: "#ffffff",
        }}
      >
        {upper(label)}
      </div>
    </div>
  );
}

/** Lettering on one side, where to find us on the other. */
export function CardFooter({ host, height, size }: { host: string; height: number; size: number }) {
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        height,
        padding: "0 60px",
      }}
    >
      <Lettering height={size} />
      <div style={{ display: "flex", fontSize: Math.round(size * 0.62), color: MUTED }}>{host}</div>
    </div>
  );
}

/** The event poster may only come from OKTAGON's own asset host - the
 * param is caller-controlled and the routes fetch it server-side. */
export function safeImageUrl(raw: string | null): string | null {
  if (!raw) return null;
  try {
    const url = new URL(raw);
    if (url.protocol === "https:" && url.hostname.endsWith("oktagonmma.com")) {
      return url.toString();
    }
  } catch {
    // not a URL - ignore
  }
  return null;
}

type CardFont = { name: string; data: ArrayBuffer; weight: 400 | 600; style: "normal" };

async function loadGoogleFont(family: string, weight: 400 | 600, text: string): Promise<CardFont | null> {
  try {
    const cssUrl = `https://fonts.googleapis.com/css2?family=${family}:wght@${weight}&text=${encodeURIComponent(text)}`;
    // no modern browser UA -> Google serves TTF, which Satori can parse
    const css = await (await fetch(cssUrl, { signal: AbortSignal.timeout(3000) })).text();
    const match = css.match(/src: url\((.+?)\) format\('(?:truetype|opentype)'\)/);
    if (!match) return null;
    const resp = await fetch(match[1], { signal: AbortSignal.timeout(3000) });
    if (!resp.ok) return null;
    return { name: family, data: await resp.arrayBuffer(), weight, style: "normal" };
  } catch {
    return null;
  }
}

/** The app's two typefaces, cut down to the glyphs a card can need (what is on
 * it plus the full Czech alphabet as insurance). Undefined when neither came
 * through - the card then falls back to Satori's own font, just without
 * háčky/čárky, instead of failing. */
export async function loadCardFonts(text: string): Promise<CardFont[] | undefined> {
  const czechAlphabet =
    "aábcčdďeéěfghiíjklmnňoópqrřsštťuúůvwxyýzž AÁBCČDĎEÉĚFGHIÍJKLMNŇOÓPQRŘSŠTŤUÚŮVWXYÝZŽ0123456789.,·:%×+-()";
  const glyphs = [...new Set(`${text}${upper(text)}${czechAlphabet}`)].join("");
  const fonts = (
    await Promise.all([loadGoogleFont("Anton", 400, glyphs), loadGoogleFont("Geist", 600, glyphs)])
  ).filter((font): font is CardFont => font !== null);
  return fonts.length ? fonts : undefined;
}

/** Pre-fetches the poster and inlines it as a data URI - if the asset
 * host is slow or down, the card just renders without a background
 * instead of failing entirely. */
export async function fetchImageDataUri(url: string): Promise<string | null> {
  try {
    const resp = await fetch(url, { signal: AbortSignal.timeout(3000) });
    if (!resp.ok) return null;
    const contentType = resp.headers.get("content-type") ?? "image/jpeg";
    if (!contentType.startsWith("image/")) return null;
    const bytes = new Uint8Array(await resp.arrayBuffer());
    let binary = "";
    const CHUNK = 8192;
    for (let i = 0; i < bytes.length; i += CHUNK) {
      binary += String.fromCharCode(...bytes.subarray(i, i + CHUNK));
    }
    return `data:${contentType};base64,${btoa(binary)}`;
  } catch {
    return null;
  }
}

export function pointsWord(n: number): string {
  if (n === 1) return "bod";
  if (n >= 2 && n <= 4) return "body";
  return "bodů";
}
