// src/app/x-rated/layout.tsx
//
// Owner directive 2026-12-05 · the /x-rated route tree is the
// standalone X-Rated public catalogue. This layout isolates the
// route's styling from the rest of /nex-native so the cream + burnt-
// orange theme never bleeds into the main app. Mobile-first.

import * as React from "react";
import type { Metadata } from "next";
import { XRATED } from "@/lib/nex-native/x-rated-public/palette";
import { XRATED_BRAND_NAME } from "@/lib/nex-native/x-rated-public/config";

export const metadata: Metadata = {
  title: `${XRATED_BRAND_NAME} · Trade & Wholesale Catalogue`,
  description:
    "X-Rated premium scaffolding belts, tool holders, lanyards and safety gear. Trade-tested, retail and wholesale welcome.",
  viewport: "width=device-width, initial-scale=1, viewport-fit=cover",
};

export default function XRatedLayout({
  children,
}: {
  readonly children: React.ReactNode;
}): React.JSX.Element {
  return (
    <div
      data-nex-xrated-root
      style={{
        background: XRATED.bgPage,
        color: XRATED.inkPrimary,
        minHeight: "100dvh",
      }}
    >
      {children}
    </div>
  );
}
