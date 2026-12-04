// src/lib/nex-native/x-rated-public/distribution-application-client.ts
//
// Owner-directive 2026-12-05 · Country Distribution Partnership page.
// Small client-side helper layer for the application form on
// /x-rated/country-distribution. Kept separate from the Order-Enquiry
// client because a distribution application is a commercial proposal
// (business + market plan + commitment questions) — not a product
// cart.
//
// Storage strategy (owner Section 11)
// -----------------------------------
// We inspected the existing enquiry infrastructure:
//   · nex_shop_enquiry (migration 372) stores metadata only — it
//     DELIBERATELY excludes the message body, email, phone, name.
//     That is correct for the guest-shop-enquiry flow, but a
//     distribution proposal needs the FULL body for HQ review.
//   · No existing "application" table or HQ list view exists in
//     nexapp. A new table + migration is required.
//
// Until the new migration is approved and applied the submission
// rail is WhatsApp — same pattern as the Order Enquiry. The owner
// receives the full application content as a formatted message on
// the X-Rated business WhatsApp (+62 813 9200 0050). The migration
// source file is prepared alongside this module (nex-supabase/
// migrations/374_nex_distribution_application_DRAFT.sql) and
// awaits a named approval phrase.
//
// Draft persistence
// -----------------
// We persist the applicant's form draft in localStorage so they
// don't lose work if they close the tab or revisit. "Clear saved
// draft" button in the UI wipes the key.

"use client";

/** Separate localStorage key for the distribution-application draft.
 *  Plain JSON; no secrets. Distinct from the Order-Enquiry customer
 *  key so clearing one doesn't touch the other. */
const DRAFT_KEY = "nex_xrated_distribution_application_v1";

export interface XRatedDistributionApplication {
  // Business information
  readonly companyName: string;
  readonly registeredCountry: string;
  readonly businessWebsite: string;
  readonly businessType: string;
  readonly yearsOperating: string;
  readonly mainActivities: string;

  // Applicant information
  readonly contactName: string;
  readonly contactPosition: string;
  readonly contactEmail: string;
  readonly contactPhone: string;

  // Distribution proposal
  readonly territoryRequested: string;
  readonly currentDistribution: string;
  readonly channelsOperated: string;
  readonly existingCustomers: string;
  readonly developmentPlan: string;
  readonly commitFullRange: "yes" | "no" | "need-to-discuss" | "";
  readonly commitRollingSchedule: "yes" | "no" | "need-to-discuss" | "";
  readonly commitDeposit: "yes" | "no" | "need-to-discuss" | "";
  readonly proposedMonthlyCommitment: string;
  readonly additionalInformation: string;

  readonly consentToContact: boolean;
}

export const XRATED_DISTRIBUTION_EMPTY: XRatedDistributionApplication = {
  companyName: "",
  registeredCountry: "",
  businessWebsite: "",
  businessType: "",
  yearsOperating: "",
  mainActivities: "",
  contactName: "",
  contactPosition: "",
  contactEmail: "",
  contactPhone: "",
  territoryRequested: "",
  currentDistribution: "",
  channelsOperated: "",
  existingCustomers: "",
  developmentPlan: "",
  commitFullRange: "",
  commitRollingSchedule: "",
  commitDeposit: "",
  proposedMonthlyCommitment: "",
  additionalInformation: "",
  consentToContact: false,
};

function safeParse<T>(raw: string | null, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

/** Read the persisted draft (empty defaults when nothing stored). */
export function readXRatedDistributionDraft(): XRatedDistributionApplication {
  if (typeof window === "undefined") return XRATED_DISTRIBUTION_EMPTY;
  const raw = window.localStorage.getItem(DRAFT_KEY);
  const parsed = safeParse<Partial<XRatedDistributionApplication>>(raw, {});
  return { ...XRATED_DISTRIBUTION_EMPTY, ...parsed };
}

/** Persist the draft so a half-finished application survives
 *  a page reload. Plain JSON. */
export function writeXRatedDistributionDraft(
  d: XRatedDistributionApplication,
): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(DRAFT_KEY, JSON.stringify(d));
  } catch {
    // ignore quota errors · non-fatal
  }
}

/** Wipe the saved draft (shared-device safety + a post-submit reset). */
export function clearXRatedDistributionDraft(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(DRAFT_KEY);
  } catch {
    // ignore storage-disabled errors · non-fatal
  }
}

/** Minimum required fields for submission. Keep this list in sync
 *  with the form's required-field indicators and with the migration's
 *  NOT NULL columns. Free-text strategy fields are intentionally
 *  optional at the form level — HQ reviews proposals in free text. */
export function isDistributionApplicationComplete(
  d: XRatedDistributionApplication,
): boolean {
  const required: ReadonlyArray<keyof XRatedDistributionApplication> = [
    "companyName",
    "registeredCountry",
    "businessType",
    "contactName",
    "contactPosition",
    "contactEmail",
    "contactPhone",
    "territoryRequested",
    "developmentPlan",
    "commitFullRange",
    "commitRollingSchedule",
    "commitDeposit",
  ];
  for (const k of required) {
    const v = d[k];
    if (typeof v === "string" && v.trim() === "") return false;
  }
  if (!d.consentToContact) return false;
  return true;
}

/** Format the application into a WhatsApp message body. Admin pastes
 *  this into their records pending the HQ list view (migration 374).
 *  Owner-sealed shape — section headers + Q/A pairs so the text is
 *  readable even without formatting. */
export function formatDistributionApplicationMessage(
  d: XRatedDistributionApplication,
): string {
  const lines: string[] = [];
  const push = (s: string): void => {
    lines.push(s);
  };
  const qa = (label: string, value: string): void => {
    push(`${label}: ${value.trim() || "—"}`);
  };
  push("X-Rated Country Distribution Application");
  push("");
  push(
    "This is a distribution-partnership enquiry. Review does not automatically grant distribution rights, wholesale pricing or territory exclusivity.",
  );
  push("");
  push("── Business information ──");
  qa("Company", d.companyName);
  qa("Registered country", d.registeredCountry);
  qa("Business website", d.businessWebsite);
  qa("Business type", d.businessType);
  qa("Years operating", d.yearsOperating);
  qa("Main activities", d.mainActivities);
  push("");
  push("── Applicant ──");
  qa("Contact name", d.contactName);
  qa("Position", d.contactPosition);
  qa("Email", d.contactEmail);
  qa("Phone", d.contactPhone);
  push("");
  push("── Distribution proposal ──");
  qa("Territory requested", d.territoryRequested);
  qa("Currently distributing other trade / scaffolding products", d.currentDistribution);
  qa("Distribution channels operated", d.channelsOperated);
  qa("Existing retail or wholesale customers", d.existingCustomers);
  qa("How they would develop the X-Rated range", d.developmentPlan);
  qa("Commit to full agreed range", d.commitFullRange);
  qa("Commit to rolling three-month production schedule", d.commitRollingSchedule);
  qa("Commit to 50% deposit per accepted production month", d.commitDeposit);
  qa("Proposed monthly commitment", d.proposedMonthlyCommitment);
  qa("Additional information", d.additionalInformation);
  push("");
  push(`Consent to be contacted: ${d.consentToContact ? "yes" : "no"}`);
  push("");
  push(
    "Please review and reply with next steps. Submission does not reserve a territory or lock commercial terms.",
  );
  return lines.join("\n");
}
