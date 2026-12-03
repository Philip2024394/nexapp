// src/lib/nex-native/hq-shop/supplier-source-service.ts
//
// HQ-only · reads evidence/xrated-pilot-2026-12-02/supplier-sources.json
// and returns per-SKU supplier source records for the HQ "Open original
// supplier page" button.
//
// Owner directive 2026-12-02 (cycle 2): the HQ admin must be able to
// click one button on any admin product row (HQ shop list · merchant
// product list · merchant order detail · merchant buyer-interest page)
// and open the ORIGINAL supplier page that product was sourced from.
// This service is the single read path for that URL.
//
// Hard rules:
//   · server-only · NEVER imported from a client component.
//   · NEVER returns a supplier URL on the customer product-detail
//     payload path.
//   · Fabrication-free · if the manifest marks a SKU as MISSING, this
//     module returns a MISSING record · it NEVER invents a URL.
//   · Cached once per process · the manifest is a tiny JSON and is
//     only edited by hand when supplier research is recovered.

import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";

/** Status taxonomy mirrors the one documented in the top of
 *  `supplier-sources.json`. Kept narrow so a typo in the JSON surfaces
 *  as UNKNOWN rather than being silently treated as VERIFIED. */
export type SupplierEvidenceStatus =
  | "VERIFIED"
  | "MISSING"
  | "DEAD"
  | "UNKNOWN";

export interface SupplierSourceRecord {
  readonly sku: string;
  readonly productUuid: string | null;
  readonly supplierName: string | null;
  readonly supplierUrl: string | null;
  readonly evidenceStatus: SupplierEvidenceStatus;
  /** Optional free-text brand hint from the pilot manifest. NOT a URL.
   *  Never rendered as a clickable link. */
  readonly brandHint: string | null;
}

const MANIFEST_RELATIVE_PATH = path.posix.join(
  "evidence",
  "xrated-pilot-2026-12-02",
  "supplier-sources.json",
);

type ManifestProduct = {
  sku?: string;
  product_uuid?: string | null;
  supplier_name?: string | null;
  supplier_url?: string | null;
  evidence_status?: string;
  brand_hint?: string | null;
};

type Manifest = {
  products?: ManifestProduct[];
};

/** Lazy, one-time load. Repeat callers get the same resolved Map. */
let manifestPromise: Promise<Map<string, SupplierSourceRecord>> | null = null;

function normaliseStatus(raw: unknown): SupplierEvidenceStatus {
  if (raw === "VERIFIED" || raw === "MISSING" || raw === "DEAD") return raw;
  return "UNKNOWN";
}

/** Safety: a URL is only treated as "wireable as a link" if it parses,
 *  uses http(s), and is NOT one of the sentinel strings the manifest
 *  uses for MISSING rows (null / empty / the word MISSING). */
function sanitiseUrl(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (trimmed.length === 0) return null;
  if (/^missing$/i.test(trimmed)) return null;
  try {
    const u = new URL(trimmed);
    if (u.protocol !== "https:" && u.protocol !== "http:") return null;
    return u.toString();
  } catch {
    return null;
  }
}

async function loadManifest(): Promise<Map<string, SupplierSourceRecord>> {
  const map = new Map<string, SupplierSourceRecord>();
  try {
    const absPath = path.join(process.cwd(), MANIFEST_RELATIVE_PATH);
    const raw = await readFile(absPath, "utf8");
    const parsed = JSON.parse(raw) as Manifest;
    const products = Array.isArray(parsed.products) ? parsed.products : [];
    for (const p of products) {
      if (!p || typeof p.sku !== "string" || p.sku.length === 0) continue;
      const status = normaliseStatus(p.evidence_status);
      const url =
        status === "VERIFIED" ? sanitiseUrl(p.supplier_url) : null;
      map.set(p.sku, {
        sku: p.sku,
        productUuid: typeof p.product_uuid === "string" ? p.product_uuid : null,
        supplierName:
          typeof p.supplier_name === "string" ? p.supplier_name : null,
        supplierUrl: url,
        evidenceStatus: status,
        brandHint: typeof p.brand_hint === "string" ? p.brand_hint : null,
      });
    }
  } catch {
    // File missing or malformed · fail-soft. Every lookup will return
    // null (no record), and the button renders the "no source recorded"
    // state. Never crash the HQ page.
  }
  return map;
}

function manifest(): Promise<Map<string, SupplierSourceRecord>> {
  if (manifestPromise == null) manifestPromise = loadManifest();
  return manifestPromise;
}

/** Return the supplier source record for a single SKU · null if the
 *  SKU is not in the manifest at all. */
export async function getSupplierSourceBySku(
  sku: string | null,
): Promise<SupplierSourceRecord | null> {
  if (sku == null || sku.length === 0) return null;
  const m = await manifest();
  return m.get(sku) ?? null;
}

/** Bulk variant · one Map lookup per SKU. */
export async function getSupplierSourcesForSkus(
  skus: ReadonlyArray<string | null>,
): Promise<Map<string, SupplierSourceRecord>> {
  const m = await manifest();
  const out = new Map<string, SupplierSourceRecord>();
  for (const sku of skus) {
    if (sku == null || sku.length === 0) continue;
    const rec = m.get(sku);
    if (rec) out.set(sku, rec);
  }
  return out;
}
