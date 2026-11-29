import { ImageResponse } from "next/og";
import { LINK_PATH, RECRUITER_PATH, WORDMARK_VIEWBOX } from "@/components/Wordmark";
import { siteDescription } from "@/lib/site";

/** The picture shown when a page of the site is shared. Drawn in code. */
export const alt = "RecruiterLink: the global directory of recruitment agencies";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

// The logo is 1185.76 x 172.6 units; drawn 880px wide it is 128px tall.
const LOGO_WIDTH = 880;
const LOGO_HEIGHT = Math.round((LOGO_WIDTH * 172.6) / 1185.76);

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          padding: "0 96px",
          background: "linear-gradient(160deg, #21174B 10%, #4C57E6 110%)",
          color: "#FFFFFF",
        }}
      >
        {/* The new logo, white "Recruiter" and pink "Link", as on navy pages. */}
        <svg width={LOGO_WIDTH} height={LOGO_HEIGHT} viewBox={WORDMARK_VIEWBOX}>
          <path fill="#FFFFFF" d={RECRUITER_PATH} />
          <path fill="#EE1E80" d={LINK_PATH} />
        </svg>
        <div style={{ display: "flex", marginTop: 40, fontSize: 46, color: "#EDEEFF" }}>
          {siteDescription}
        </div>
      </div>
    ),
    size,
  );
}
