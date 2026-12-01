// src/app/nexcorner/page.tsx
//
// NEX Coming Soon public landing (RSC).
// Authored 2026-11-18 · rebranded 2026-12-02 per owner directive
// "TEMPORARY COMING SOON GATE FOR PUBLIC WEBSITE TRAFFIC".
//
// Content rules (owner-sealed 2026-12-02):
//   · Primary objective: collect email addresses from people who want to
//     be notified when NEX launches.
//   · Mobile-first (390 px viewport primary · desktop centred in sealed
//     phone frame).
//   · Premium, modern, trustworthy — never an error page.
//   · NEX platform branding (not a Nexcorner sub-product). The URL
//     remains `/nexcorner` for continuity with the existing middleware
//     gate + env flag naming, but the visible page represents NEX.
//   · The email signup form is the only CTA. Buying-guides secondary
//     section is DELIBERATELY removed per owner's "keep this focused on
//     email signup" direction (guides remain reachable via direct URL —
//     allowlist entries are unchanged — but not surfaced here).
//   · Footer carries the verified legal-page links that currently exist
//     (/nex-native/privacy, /nex-native/terms).
//
// This page is force-dynamic because the prelaunch feature flag is read
// at request time by the server action. The visible HTML does not vary
// with flag state — we always render the landing form so the page stays
// truthful even when the flag is OFF on a dev stage.

import type { JSX } from "react";
import Link from "next/link";

import { NotifyAtLaunchForm } from "./_notify-form";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export default function NexcornerLandingPage(): JSX.Element {
  return (
    <div className="nx-stage">
      <main className="nx-frame" aria-labelledby="nexcorner-title">
        <span className="nx-eyebrow">NEX</span>
        <h1 id="nexcorner-title" className="nx-title">
          Something new is coming.
        </h1>
        <p className="nx-subtitle">
          We're getting NEX ready. A new way for customers and businesses to
          connect directly.
        </p>
        <p className="nx-subtitle">
          Be among the first to know when we launch.
        </p>

        <NotifyAtLaunchForm />

        <footer className="nx-footer">
          <p>
            NEX is in a prelaunch phase. We only store the email address you
            submit above, so we can let you know when NEX opens.
          </p>
          <nav className="nx-footer-links" aria-label="Footer">
            <Link href="/nex-native/privacy">Privacy</Link>
            <Link href="/nex-native/terms">Terms</Link>
          </nav>
        </footer>
      </main>
    </div>
  );
}
