import { ImageResponse } from "next/og";
import { getPublishedSite } from "@/lib/server/published-site";
import { siteDescription } from "@/lib/site-meta";

export const alt = "Website preview";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/**
 * Link-preview card for a published site, from its name, description and theme colours.
 * (Urdu text uses the default font of next/og, which has no Nastaliq; the colours and layout still match.)
 */
export default async function PublishedSiteImage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const published = await getPublishedSite(slug);
  const theme = published?.site.theme ?? { primary: "#7C3AED", background: "#ffffff", text: "#111111" };
  const name = published?.site.name ?? "BolSite";
  const description = published ? siteDescription(published.site) : "";
  const rtl = published?.site.language === "ur";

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
          background: theme.background,
          color: theme.text,
          borderTop: `24px solid ${theme.primary}`,
          fontFamily: "sans-serif",
          textAlign: rtl ? "right" : "left",
        }}
      >
        <div style={{ display: "flex", flexDirection: "column", gap: 28 }}>
          <div style={{ fontSize: 88, fontWeight: 800, lineHeight: 1.05, letterSpacing: rtl ? 0 : -3 }}>{name.slice(0, 60)}</div>
          {description && <div style={{ fontSize: 36, opacity: 0.75, lineHeight: 1.3 }}>{description.slice(0, 140)}</div>}
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 16, fontSize: 28 }}>
          <div style={{ width: 28, height: 28, borderRadius: 14, background: theme.primary }} />
          {/* One text node: next/og requires display:flex on any div with more than one child. */}
          <div style={{ opacity: 0.7 }}>{`/s/${slug}`}</div>
        </div>
      </div>
    ),
    size,
  );
}
