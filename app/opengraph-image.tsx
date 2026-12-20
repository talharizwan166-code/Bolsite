import { ImageResponse } from "next/og";

export const alt = "BolSite: speak, and your website appears";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/** Social preview card, generated at build time with next/og. */
export default function OpenGraphImage() {
  const bars = [28, 52, 80, 44, 22];
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "72px 80px",
          background: "radial-gradient(ellipse at top left, #4c1d95 0%, #17121f 55%, #0f0d14 100%)",
          color: "white",
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
          <div style={{ width: 72, height: 72, borderRadius: 18, background: "#7C3AED", display: "flex", alignItems: "center", justifyContent: "center", gap: 6 }}>
            {bars.map((h, i) => (
              <div key={i} style={{ width: 7, height: h * 0.6, borderRadius: 4, background: "white" }} />
            ))}
          </div>
          <div style={{ fontSize: 40, fontWeight: 700, letterSpacing: -1 }}>BolSite</div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
          <div style={{ fontSize: 92, fontWeight: 800, letterSpacing: -4, lineHeight: 1 }}>Speak. Your website appears.</div>
          <div style={{ fontSize: 34, color: "#c4b5fd" }}>A free voice website builder for English and Urdu.</div>
        </div>
      </div>
    ),
    size,
  );
}
