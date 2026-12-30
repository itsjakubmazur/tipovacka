import { ImageResponse } from "next/og";
import { BLACK, Lettering, Mark, YELLOW } from "@/lib/og-card";

export const alt = "OKTAGON GARÁŽ Tipovačka";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/** What a chat shows when someone pastes a link to the app. */
export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          gap: 56,
          backgroundColor: BLACK,
        }}
      >
        <Mark size={300} color={YELLOW} />
        <Lettering height={88} />
      </div>
    ),
    { ...size }
  );
}
