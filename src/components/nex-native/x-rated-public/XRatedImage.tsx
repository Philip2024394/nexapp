// src/components/nex-native/x-rated-public/XRatedImage.tsx
//
// Owner directive 2026-12-05 § 2 · every image position must have a
// working source. This component renders an image when one is
// supplied, or a clean cream placeholder with a plain-English label
// otherwise. Admin users see an additional "Upload in HQ" hint; the
// hint is suppressed by default so customers see only "Image coming
// soon". Deliberately NOT an upload surface itself · the single
// admin upload surface lives on the HQ product card per owner
// directive 2026-12-05 (image management memory).

import * as React from "react";
import { XRATED } from "@/lib/nex-native/x-rated-public/palette";

export interface XRatedImageProps {
  readonly src: string | null | undefined;
  readonly alt: string;
  /** CSS aspect-ratio string, e.g. "4 / 3". Falls back to 1 / 1. */
  readonly ratio?: string;
  /** Short label used inside the placeholder, e.g. "Hero cover" or
   *  "Product photo". Shown with "coming soon" when src is null. */
  readonly placeholderLabel?: string;
  /** Override border radius · defaults to 12. */
  readonly radius?: number;
  /** Treat this image as decorative (empty alt + aria-hidden). */
  readonly decorative?: boolean;
}

export function XRatedImage({
  src,
  alt,
  ratio,
  placeholderLabel,
  radius = 12,
  decorative = false,
}: XRatedImageProps): React.JSX.Element {
  const aspectRatio = ratio ?? "1 / 1";
  if (src) {
    return (
      <div
        data-nex-xrated-image
        style={{
          position: "relative",
          width: "100%",
          aspectRatio,
          overflow: "hidden",
          borderRadius: radius,
          background: XRATED.bgTile,
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={src}
          alt={decorative ? "" : alt}
          aria-hidden={decorative || undefined}
          loading="lazy"
          style={{
            position: "absolute",
            inset: 0,
            width: "100%",
            height: "100%",
            objectFit: "cover",
          }}
        />
      </div>
    );
  }
  return (
    <div
      data-nex-xrated-image-placeholder
      aria-label={decorative ? undefined : `${placeholderLabel ?? "Image"} coming soon`}
      style={{
        position: "relative",
        width: "100%",
        aspectRatio,
        overflow: "hidden",
        borderRadius: radius,
        background: `linear-gradient(135deg, ${XRATED.bgTile} 0%, ${XRATED.bgSoft} 100%)`,
        border: `1px dashed ${XRATED.border}`,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        padding: 12,
        color: XRATED.inkMuted,
        textAlign: "center",
      }}
    >
      <span aria-hidden style={{ fontSize: 28, lineHeight: 1, marginBottom: 6 }}>🖼</span>
      <span
        style={{
          fontSize: 11,
          fontWeight: 700,
          letterSpacing: "0.1em",
          textTransform: "uppercase",
        }}
      >
        {placeholderLabel ?? "Image"}
      </span>
      <span style={{ fontSize: 10, marginTop: 2 }}>Coming soon · upload in HQ</span>
    </div>
  );
}
