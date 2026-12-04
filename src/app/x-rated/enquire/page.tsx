// src/app/x-rated/enquire/page.tsx
//
// Owner directive 2026-12-05 · Order-Enquiry Model + Navigation
// Doctrine. The customer-facing "Contact Us" page now lives at
// /x-rated/contact · this route stays only to redirect legacy
// links + bookmarks. Permanent (308) redirect so search engines
// move the canonical URL.

import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export default function XRatedEnquireLegacyRedirect(): never {
  redirect("/x-rated/contact");
}
