"use client";

// src/app/x-rated/country-distribution/_client.tsx
//
// Owner-directive 2026-12-05 · Country Distribution Partnership
// application form. Collects the full business + applicant +
// proposal block and submits via WhatsApp (rail consistent with the
// Order-Enquiry doctrine). DB storage + HQ list view are pending
// migration 374 — see the DRAFT file. Submission is enquiry-only ·
// no automatic distribution rights · no territory exclusivity · no
// wholesale pricing commitment.

import * as React from "react";
import { XRATED } from "@/lib/nex-native/x-rated-public/palette";
import {
  XRATED_WHATSAPP_NUMBER,
  isConfigured,
} from "@/lib/nex-native/x-rated-public/config";
import {
  readXRatedDistributionDraft,
  writeXRatedDistributionDraft,
  clearXRatedDistributionDraft,
  formatDistributionApplicationMessage,
  isDistributionApplicationComplete,
  XRATED_DISTRIBUTION_EMPTY,
  type XRatedDistributionApplication,
} from "@/lib/nex-native/x-rated-public/distribution-application-client";

function openWhatsApp(text: string): boolean {
  if (!isConfigured(XRATED_WHATSAPP_NUMBER)) return false;
  const digits = XRATED_WHATSAPP_NUMBER.replace(/\D+/g, "");
  if (digits.length === 0) return false;
  const url = `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
  window.open(url, "_blank", "noopener,noreferrer");
  return true;
}

type ThreeState = "yes" | "no" | "need-to-discuss" | "";

export function XRatedDistributionApplicationClient(): React.JSX.Element {
  const [mounted, setMounted] = React.useState(false);
  const [draft, setDraft] =
    React.useState<XRatedDistributionApplication>(XRATED_DISTRIBUTION_EMPTY);
  const [submitted, setSubmitted] = React.useState(false);
  const [message, setMessage] = React.useState<string | null>(null);

  React.useEffect(() => {
    setMounted(true);
    setDraft(readXRatedDistributionDraft());
  }, []);

  React.useEffect(() => {
    if (!mounted) return;
    writeXRatedDistributionDraft(draft);
  }, [draft, mounted]);

  const waConfigured = isConfigured(XRATED_WHATSAPP_NUMBER);
  const complete = isDistributionApplicationComplete(draft);

  function update<K extends keyof XRatedDistributionApplication>(
    k: K,
    v: XRatedDistributionApplication[K],
  ): void {
    setDraft((prev) => ({ ...prev, [k]: v }));
  }

  function handleSubmit(e: React.FormEvent<HTMLFormElement>): void {
    e.preventDefault();
    setMessage(null);
    if (!complete) {
      setMessage(
        "Please complete every required field and confirm you consent to be contacted.",
      );
      return;
    }
    const text = formatDistributionApplicationMessage(draft);
    const opened = openWhatsApp(text);
    if (!opened) {
      setMessage(
        "WhatsApp is temporarily unavailable. Please visit the Contact page or try again shortly.",
      );
      return;
    }
    setSubmitted(true);
    setMessage(null);
  }

  if (submitted) {
    return (
      <div
        role="status"
        data-nex-xrated-distribution-submitted
        style={{
          padding: "26px 20px",
          borderRadius: 14,
          background: XRATED.bgCard,
          border: `1px solid ${XRATED.border}`,
          color: XRATED.inkBody,
          lineHeight: 1.6,
          fontSize: 14,
        }}
      >
        <h3
          style={{
            margin: "0 0 10px",
            fontSize: 18,
            fontWeight: 900,
            color: XRATED.inkPrimary,
          }}
        >
          Thank you for your interest in X-Rated Country Distribution.
        </h3>
        <p style={{ margin: "0 0 8px" }}>
          Your application has been received for review. Submission does not
          automatically grant distribution rights, territory exclusivity or
          wholesale pricing. We will contact you to discuss your proposal and
          any further requirements.
        </p>
        <button
          type="button"
          onClick={() => {
            clearXRatedDistributionDraft();
            setDraft(XRATED_DISTRIBUTION_EMPTY);
            setSubmitted(false);
          }}
          style={{
            marginTop: 10,
            background: "transparent",
            border: `1px solid ${XRATED.border}`,
            color: XRATED.inkDim,
            padding: "7px 14px",
            borderRadius: 999,
            fontSize: 11,
            fontWeight: 800,
            letterSpacing: "0.06em",
            textTransform: "uppercase",
            cursor: "pointer",
          }}
        >
          Start a new application
        </button>
      </div>
    );
  }

  return (
    <form
      data-nex-xrated-distribution-form
      onSubmit={handleSubmit}
      style={{ display: "flex", flexDirection: "column", gap: 16 }}
    >
      <SectionHeader
        title="Business information"
        actionLabel="Clear saved draft"
        onAction={() => {
          if (
            window.confirm(
              "Clear this saved application draft from your browser? Unsubmitted fields will be lost.",
            )
          ) {
            clearXRatedDistributionDraft();
            setDraft(XRATED_DISTRIBUTION_EMPTY);
          }
        }}
      />
      <TextField
        label="Company / business name"
        required
        value={draft.companyName}
        onChange={(v) => update("companyName", v)}
        autoComplete="organization"
      />
      <TextField
        label="Registered country"
        required
        value={draft.registeredCountry}
        onChange={(v) => update("registeredCountry", v)}
        autoComplete="country-name"
      />
      <TextField
        label="Business website"
        value={draft.businessWebsite}
        onChange={(v) => update("businessWebsite", v)}
        type="url"
        autoComplete="url"
      />
      <TextField
        label="Business type"
        required
        value={draft.businessType}
        onChange={(v) => update("businessType", v)}
        placeholder="Wholesale · trade distributor · retailer · importer · etc."
      />
      <TextField
        label="Years operating"
        value={draft.yearsOperating}
        onChange={(v) => update("yearsOperating", v)}
      />
      <TextAreaField
        label="Main business activities"
        value={draft.mainActivities}
        onChange={(v) => update("mainActivities", v)}
        placeholder="Brief summary of your current product range, customers and markets."
      />

      <SectionHeader title="Applicant" />
      <TextField
        label="Contact person's full name"
        required
        value={draft.contactName}
        onChange={(v) => update("contactName", v)}
        autoComplete="name"
      />
      <TextField
        label="Position within the business"
        required
        value={draft.contactPosition}
        onChange={(v) => update("contactPosition", v)}
        autoComplete="organization-title"
      />
      <TextField
        label="Business email"
        required
        type="email"
        value={draft.contactEmail}
        onChange={(v) => update("contactEmail", v)}
        autoComplete="email"
      />
      <TextField
        label="Telephone number"
        required
        type="tel"
        value={draft.contactPhone}
        onChange={(v) => update("contactPhone", v)}
        autoComplete="tel"
      />

      <SectionHeader title="Distribution proposal" />
      <TextField
        label="Country or territory requested"
        required
        value={draft.territoryRequested}
        onChange={(v) => update("territoryRequested", v)}
      />
      <TextField
        label="Currently distributing other trade or scaffolding products?"
        value={draft.currentDistribution}
        onChange={(v) => update("currentDistribution", v)}
        placeholder="e.g. Yes — tool belts and PPE across 40 trade accounts"
      />
      <TextAreaField
        label="What distribution channels do you operate?"
        value={draft.channelsOperated}
        onChange={(v) => update("channelsOperated", v)}
        placeholder="Retail, trade counter, e-commerce, field reps, importers, etc."
      />
      <TextAreaField
        label="Do you have established retail or wholesale customers?"
        value={draft.existingCustomers}
        onChange={(v) => update("existingCustomers", v)}
      />
      <TextAreaField
        label="How would you develop the X-Rated range in your country?"
        required
        value={draft.developmentPlan}
        onChange={(v) => update("developmentPlan", v)}
        placeholder="Market plan: opening range, target customers, promotion, timeline."
      />

      <ThreeStateField
        label="Can your business commit to representing the complete agreed product range?"
        required
        value={draft.commitFullRange}
        onChange={(v) => update("commitFullRange", v as ThreeState)}
      />
      <ThreeStateField
        label="Can your business maintain a rolling three-month production order schedule?"
        required
        value={draft.commitRollingSchedule}
        onChange={(v) => update("commitRollingSchedule", v as ThreeState)}
      />
      <ThreeStateField
        label="Can your business meet the 50% deposit requirement for each accepted production month?"
        required
        value={draft.commitDeposit}
        onChange={(v) => update("commitDeposit", v as ThreeState)}
      />
      <TextField
        label="Estimated monthly purchasing commitment or proposed monthly order value"
        value={draft.proposedMonthlyCommitment}
        onChange={(v) => update("proposedMonthlyCommitment", v)}
        placeholder="e.g. GBP 8,000–12,000 per month (ramping over Q1)"
      />
      <TextAreaField
        label="Additional information"
        value={draft.additionalInformation}
        onChange={(v) => update("additionalInformation", v)}
        placeholder="Anything else that would help us assess your proposal."
      />

      <ConsentField
        checked={draft.consentToContact}
        onChange={(v) => update("consentToContact", v)}
      />

      <button
        type="submit"
        data-nex-xrated-distribution-submit
        style={{
          marginTop: 6,
          padding: "14px 18px",
          borderRadius: 999,
          background: waConfigured ? "#FF7A1A" : XRATED.bgSoft,
          color: waConfigured ? "#000000" : XRATED.inkMuted,
          border: waConfigured ? "1px solid #CC5200" : `1px dashed ${XRATED.border}`,
          fontSize: 13,
          fontWeight: 900,
          letterSpacing: "0.04em",
          textTransform: "uppercase",
          cursor: waConfigured ? "pointer" : "not-allowed",
          boxShadow: waConfigured ? "0 3px 8px rgba(204,82,0,0.28)" : "none",
        }}
      >
        {waConfigured
          ? "Submit Distribution Application"
          : "Contact rail pending — see Contact Us"}
      </button>

      {message ? (
        <div
          role="status"
          data-nex-xrated-distribution-message
          style={{
            padding: "10px 12px",
            borderRadius: 10,
            background: XRATED.bgCard,
            border: `1px solid ${XRATED.border}`,
            color: XRATED.inkBody,
            fontSize: 12.5,
            lineHeight: 1.5,
          }}
        >
          {message}
        </div>
      ) : null}
    </form>
  );
}

/* ───────────────────────── Field primitives ───────────────────────── */

function SectionHeader({
  title,
  actionLabel,
  onAction,
}: {
  readonly title: string;
  readonly actionLabel?: string;
  readonly onAction?: () => void;
}): React.JSX.Element {
  return (
    <header
      style={{
        borderBottom: `1px solid ${XRATED.border}`,
        paddingBottom: 6,
        marginTop: 6,
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 10,
        flexWrap: "wrap",
      }}
    >
      <h3
        style={{
          margin: 0,
          fontSize: 13,
          fontWeight: 900,
          letterSpacing: "0.12em",
          textTransform: "uppercase",
          color: XRATED.inkDim,
        }}
      >
        {title}
      </h3>
      {actionLabel && onAction ? (
        <button
          type="button"
          onClick={onAction}
          style={{
            background: "transparent",
            border: `1px solid ${XRATED.border}`,
            color: XRATED.inkDim,
            fontSize: 10.5,
            fontWeight: 800,
            letterSpacing: "0.06em",
            textTransform: "uppercase",
            padding: "5px 10px",
            borderRadius: 999,
            cursor: "pointer",
          }}
        >
          {actionLabel}
        </button>
      ) : null}
    </header>
  );
}

function TextField({
  label,
  value,
  onChange,
  type = "text",
  autoComplete,
  required,
  placeholder,
}: {
  readonly label: string;
  readonly value: string;
  readonly onChange: (v: string) => void;
  readonly type?: string;
  readonly autoComplete?: string;
  readonly required?: boolean;
  readonly placeholder?: string;
}): React.JSX.Element {
  return (
    <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
      <span
        style={{
          fontSize: 11,
          fontWeight: 800,
          color: XRATED.inkDim,
          letterSpacing: "0.04em",
          textTransform: "uppercase",
        }}
      >
        {label}
        {required ? (
          <span aria-hidden style={{ color: XRATED.accentDeep, marginLeft: 3 }}>
            *
          </span>
        ) : null}
      </span>
      <input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        autoComplete={autoComplete}
        required={required}
        placeholder={placeholder}
        style={{
          padding: "10px 12px",
          borderRadius: 10,
          border: `1px solid ${XRATED.border}`,
          background: XRATED.bgCard,
          color: XRATED.inkPrimary,
          fontSize: 14,
          fontFamily: "inherit",
        }}
      />
    </label>
  );
}

function TextAreaField({
  label,
  value,
  onChange,
  autoComplete,
  required,
  placeholder,
}: {
  readonly label: string;
  readonly value: string;
  readonly onChange: (v: string) => void;
  readonly autoComplete?: string;
  readonly required?: boolean;
  readonly placeholder?: string;
}): React.JSX.Element {
  return (
    <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
      <span
        style={{
          fontSize: 11,
          fontWeight: 800,
          color: XRATED.inkDim,
          letterSpacing: "0.04em",
          textTransform: "uppercase",
        }}
      >
        {label}
        {required ? (
          <span aria-hidden style={{ color: XRATED.accentDeep, marginLeft: 3 }}>
            *
          </span>
        ) : null}
      </span>
      <textarea
        value={value}
        onChange={(e) => onChange(e.target.value)}
        autoComplete={autoComplete}
        required={required}
        placeholder={placeholder}
        rows={4}
        style={{
          padding: "10px 12px",
          borderRadius: 10,
          border: `1px solid ${XRATED.border}`,
          background: XRATED.bgCard,
          color: XRATED.inkPrimary,
          fontSize: 14,
          fontFamily: "inherit",
          resize: "vertical",
        }}
      />
    </label>
  );
}

function ThreeStateField({
  label,
  value,
  onChange,
  required,
}: {
  readonly label: string;
  readonly value: ThreeState;
  readonly onChange: (v: ThreeState) => void;
  readonly required?: boolean;
}): React.JSX.Element {
  const options: ReadonlyArray<{ readonly v: ThreeState; readonly l: string }> = [
    { v: "yes", l: "Yes" },
    { v: "need-to-discuss", l: "Need to discuss" },
    { v: "no", l: "No" },
  ];
  return (
    <fieldset
      style={{
        border: "none",
        padding: 0,
        margin: 0,
        display: "flex",
        flexDirection: "column",
        gap: 6,
      }}
    >
      <legend
        style={{
          fontSize: 11,
          fontWeight: 800,
          color: XRATED.inkDim,
          letterSpacing: "0.04em",
          textTransform: "uppercase",
          marginBottom: 2,
        }}
      >
        {label}
        {required ? (
          <span aria-hidden style={{ color: XRATED.accentDeep, marginLeft: 3 }}>
            *
          </span>
        ) : null}
      </legend>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        {options.map((o) => {
          const active = value === o.v;
          return (
            <label
              key={o.v}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
                padding: "8px 14px",
                borderRadius: 999,
                background: active ? XRATED.accentSoft : XRATED.bgCard,
                border: active
                  ? `1px solid ${XRATED.accentDeep}`
                  : `1px solid ${XRATED.border}`,
                fontSize: 12.5,
                fontWeight: 800,
                color: active ? XRATED.accentDeep : XRATED.inkBody,
                cursor: "pointer",
              }}
            >
              <input
                type="radio"
                name={label}
                value={o.v}
                checked={active}
                onChange={() => onChange(o.v)}
                style={{ margin: 0 }}
              />
              {o.l}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

function ConsentField({
  checked,
  onChange,
}: {
  readonly checked: boolean;
  readonly onChange: (v: boolean) => void;
}): React.JSX.Element {
  return (
    <label
      style={{
        display: "flex",
        gap: 10,
        alignItems: "flex-start",
        padding: "12px 14px",
        background: XRATED.bgSoft,
        border: `1px solid ${XRATED.border}`,
        borderRadius: 10,
        cursor: "pointer",
      }}
    >
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        style={{ marginTop: 3, width: 16, height: 16 }}
      />
      <span style={{ fontSize: 12.5, lineHeight: 1.5, color: XRATED.inkBody }}>
        I consent to be contacted by X-Rated about my distribution application.
        I understand that submission does not grant distribution rights,
        territory exclusivity or wholesale pricing, and that any partnership
        requires a separately agreed written distribution agreement. See the
        X-Rated{" "}
        <a
          href="/x-rated/contact"
          style={{ color: XRATED.accentDeep, fontWeight: 800 }}
        >
          Contact page
        </a>{" "}
        for how to reach us about privacy questions.
      </span>
    </label>
  );
}
