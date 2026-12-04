// src/lib/nex-native/x-rated-public/contact-links.ts
//
// Owner directive 2026-12-05 (revised) · WhatsApp-only enquiry rail.
// Builds a wa.me link that pre-fills a context-aware message so a
// buyer tapping "Chat on WhatsApp" from a product page lands in a
// chat with the product name + SKU already quoted. Email is OUT.
//
// Pure functions · no component imports · safe to call from server
// components, client components, or the enquiry page.

import {
  XRATED_WHATSAPP_NUMBER,
  XRATED_BRAND_NAME,
  isConfigured,
} from "./config";

export interface EnquiryContext {
  /** Optional product name pre-filled into the enquiry message. */
  readonly productName?: string | null;
  /** Optional SKU for the seller to find the product fast. */
  readonly sku?: string | null;
  /** Short topic / subject, e.g. "Bulk order enquiry". Defaults to a
   *  generic product enquiry. */
  readonly subject?: string;
}

function buildMessage(ctx: EnquiryContext): string {
  const subject = ctx.subject?.trim() || "Product enquiry";
  const lines: string[] = [`Hi ${XRATED_BRAND_NAME}`, ""];
  lines.push(subject);
  if (ctx.productName) {
    lines.push("");
    lines.push(`Product: ${ctx.productName}${ctx.sku ? ` (${ctx.sku})` : ""}`);
  }
  lines.push("");
  lines.push("Please share pricing, availability and delivery options.");
  return lines.join("\n");
}

/** Return the wa.me URL for the given context, or null when the
 *  WhatsApp number is still a placeholder. */
export function whatsappLink(ctx: EnquiryContext = {}): string | null {
  if (!isConfigured(XRATED_WHATSAPP_NUMBER)) return null;
  // wa.me requires digits only, no +, no spaces.
  const digits = XRATED_WHATSAPP_NUMBER.replace(/\D+/g, "");
  if (digits.length === 0) return null;
  const encoded = encodeURIComponent(buildMessage(ctx));
  return `https://wa.me/${digits}?text=${encoded}`;
}

