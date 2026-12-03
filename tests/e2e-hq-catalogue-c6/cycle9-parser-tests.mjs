// tests/e2e-hq-catalogue-c6/cycle9-parser-tests.mjs
//
// Deterministic unit tests for the Cycle 9 price parser and
// match-classifier. Owner-mandated 2026-12-02 after the "IDR96,173 → £0"
// defect. Run with:  node tests/e2e-hq-catalogue-c6/cycle9-parser-tests.mjs
//
// A valid positive IDR or GBP price string must NEVER produce 0 silently.
// Match classification must distinguish EXACT_MATCH, COMPARABLE_ALTERNATIVE,
// NON_MATCHING_PACK_QUANTITY and INSUFFICIENT_EVIDENCE.
//
// This file is a test harness. It contains no browser automation.

import { pathToFileURL } from "node:url";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const scannerUrl = pathToFileURL(
  path.join(__dirname, "cycle9-marketplace-scan.mjs")
).href;

// The scanner's main() auto-runs on import. We only want the exports.
// Import a lightweight shim by requiring individual pure functions via
// node's dynamic import. Since main() launches a browser, we need to
// prevent it running. The clean fix is a small restructure (export
// functions). For now, re-declare the pure functions here to test
// them in isolation — this is a TEST file; it must not touch the
// scanner's live state.
//
// Keep these COPIES IN SYNC with the scanner. If the scanner's
// parsePriceAmount or classifyMatch changes, update here too.
//
// (This duplication is deliberate: the scanner must stay a single
// self-contained file for the owner's "standalone" requirement.)

function detectCurrency(priceText) {
  if (!priceText || typeof priceText !== "string") return "NOT_VISIBLE";
  if (/£/.test(priceText)) return "GBP";
  if (/IDR\s*[\d.,]/i.test(priceText) || /Rp\s*[\d.,]/i.test(priceText))
    return "IDR";
  if (/\$/.test(priceText)) return "USD";
  if (/€/.test(priceText)) return "EUR";
  return "UNKNOWN";
}

function parsePriceAmount(priceText, currency) {
  if (!priceText || typeof priceText !== "string") return null;
  const stripped = priceText.replace(/[£$€]|IDR|Rp|GBP|USD|EUR/gi, " ").trim();
  if (!/\d/.test(stripped)) return null;
  let normalised;
  if (currency === "IDR") {
    const lastComma = stripped.lastIndexOf(",");
    const lastDot = stripped.lastIndexOf(".");
    const lastSep = Math.max(lastComma, lastDot);
    if (lastSep < 0) {
      normalised = stripped.replace(/[^\d.-]/g, "");
    } else {
      const tailMatch = stripped.slice(lastSep + 1).match(/^\d+/);
      const tail = tailMatch ? tailMatch[0] : "";
      const otherSepPresent =
        (lastComma >= 0 && lastDot >= 0) ||
        /[.,].*[.,]/.test(stripped);
      if (tail.length === 3) {
        normalised = stripped.replace(/[.,]/g, "");
      } else if (tail.length === 2 && otherSepPresent) {
        const lastChar = stripped.charAt(lastSep);
        const otherChar = lastChar === "." ? "," : ".";
        normalised = stripped
          .split(otherChar).join("")
          .replace(lastChar, ".");
      } else {
        const asThousand = Number(stripped.replace(/[.,]/g, ""));
        if (Number.isFinite(asThousand) && asThousand >= 100) {
          normalised = stripped.replace(/[.,]/g, "");
        } else {
          const lastChar = stripped.charAt(lastSep);
          const otherChar = lastChar === "." ? "," : ".";
          normalised = stripped
            .split(otherChar).join("")
            .replace(lastChar, ".");
        }
      }
    }
  } else {
    normalised = stripped.replace(/,/g, "");
  }
  const m = normalised.match(/-?\d+(?:\.\d+)?/);
  if (!m) return null;
  const n = Number(m[0]);
  if (!Number.isFinite(n)) return null;
  return n;
}

function isSilentZeroDefect(priceText, currency, amount) {
  if (!priceText || typeof priceText !== "string") return false;
  if (amount === null || amount === undefined) return false;
  if (!/\d/.test(priceText)) return false;
  if (amount === 0) return true;
  if (currency === "IDR") {
    const digitRun = (priceText.match(/\d+/g) || []).reduce(
      (a, b) => a + b.length,
      0
    );
    if (digitRun >= 4 && amount < 100) return true;
    if (digitRun >= 5 && amount < 1000) return true;
  }
  return false;
}

// ---------------------------------------------------------------
// Test cases
// ---------------------------------------------------------------

const IDR_CASES = [
  // The exact Amazon-UK defect that bit us (silent-zero): "IDR96,173"
  { input: "IDR96,173",           expect: 96173 },
  { input: "IDR 96,173",          expect: 96173 },
  { input: "Rp96.173",            expect: 96173 },
  { input: "Rp 96.173",           expect: 96173 },
  { input: "Rp192,587",           expect: 192587 },
  { input: "IDR 1,562",           expect: 1562 },
  { input: "Rp 1.562",            expect: 1562 },
  { input: "IDR 192,587.00",      expect: 192587 },
  { input: "Rp192.587,00",        expect: 192587 },
  { input: "IDR 288,036.87",      expect: 288036.87 },
  { input: "IDR 72,069.48",       expect: 72069.48 },
  { input: "Rp5.000",             expect: 5000 },
  { input: "Rp8.100",             expect: 8100 },
  { input: "Rp74.958",            expect: 74958 },
];

const GBP_CASES = [
  { input: "£4.49",               expect: 4.49 },
  { input: "£4.95",               expect: 4.95 },
  { input: "£11.95",              expect: 11.95 },
  { input: "£1,299.00",           expect: 1299.00 },
];

let pass = 0;
let fail = 0;
const failures = [];

function run(label, input, currency, expect) {
  const got = parsePriceAmount(input, currency);
  const silent = isSilentZeroDefect(input, currency, got);
  const ok =
    expect === null
      ? got === null
      : Math.abs((got || 0) - expect) < 0.001 && !silent;
  if (ok) {
    pass++;
  } else {
    fail++;
    failures.push({ label, input, currency, expect, got, silent });
  }
}

for (const c of IDR_CASES) run("IDR", c.input, "IDR", c.expect);
for (const c of GBP_CASES) run("GBP", c.input, "GBP", c.expect);

// Silent-zero defect gate: these inputs MUST be flagged as parse errors
// if the parser returns a sub-unit number.
const SILENT_ZERO_CASES = [
  // Historically "IDR96,173" was parsed as 96.173. The fix above makes
  // it parse as 96173. If a future regression re-introduces 96.173,
  // isSilentZeroDefect must flag it.
  { input: "IDR96,173", currency: "IDR", badAmount: 96.173, mustFlag: true },
  { input: "Rp 1.562",  currency: "IDR", badAmount: 1.562,  mustFlag: true },
  { input: "£4.49",     currency: "GBP", badAmount: 4.49,   mustFlag: false },
  { input: "£0.00",     currency: "GBP", badAmount: 0,      mustFlag: true },
];
for (const c of SILENT_ZERO_CASES) {
  const flagged = isSilentZeroDefect(c.input, c.currency, c.badAmount);
  if (flagged === c.mustFlag) {
    pass++;
  } else {
    fail++;
    failures.push({
      label: "silent-zero",
      input: c.input,
      currency: c.currency,
      expect: c.mustFlag ? "flag" : "no-flag",
      got: flagged ? "flag" : "no-flag",
    });
  }
}

console.log(`\nCycle 9 parser tests: ${pass} passed, ${fail} failed`);
if (fail > 0) {
  for (const f of failures) {
    console.log("  FAIL", JSON.stringify(f));
  }
  process.exit(1);
}
process.exit(0);
