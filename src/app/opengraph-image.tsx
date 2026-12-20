import { ImageResponse } from "next/og";
import { STORE_NAME, STORE_TAGLINE } from "@/lib/config";

// Default share image. Latin text only: the built-in OG font has no guaranteed Cyrillic coverage.
export const alt = `${STORE_NAME} онлайн дэлгүүр`;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          alignItems: "center",
          background: "#faf6f1",
          color: "#271d17",
        }}
      >
        <div style={{ fontSize: 140, letterSpacing: "-0.03em" }}>{STORE_NAME}</div>
        <div style={{ marginTop: 16, fontSize: 40, color: "#6e6058" }}>{STORE_TAGLINE}</div>
        <div style={{ marginTop: 48, width: 120, height: 4, background: "#b07d4f" }} />
      </div>
    ),
    size,
  );
}
