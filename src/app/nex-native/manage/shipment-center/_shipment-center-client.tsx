"use client";

// src/app/nex-native/manage/shipment-center/_shipment-center-client.tsx
//
// Owner directive 2026-11-30 · Shipment Center · cream-background
// landing with a cinematic DHL cargo jet flyover.
//
// Animation design (owner 2026-11-30 · fifth pass · header flyby):
//   · Plane begins tiny on the top-left header side (just off-screen).
//   · Travels horizontally across the header band toward the right.
//   · Scales up subtly as it crosses mid-screen (gentle perspective).
//   · Exits off the top-right edge of the frame.
//   · Loops infinitely. Plane sprite is mirrored horizontally so it
//     faces its direction of travel (right).
//
// Owner directive 2026-11-30 (third pass) · drawer swap · instead of
// the shared NEX ControlDrawer we mount the X-Rated Tool Belts shop
// burger menu (the drawer the user is already familiar with). Content
// is resolved on the server · see page.tsx · and threaded down here
// as a single `content` prop.
//
// Owner directive 2026-11-30 (fourth pass) · plane keyframes live
// in a plain <style> tag (NOT styled-jsx). styled-jsx scopes keyframe
// *names* with a per-file hash · the inline `animation:` string on
// the plane div can't reach the scoped name, which is why the plane
// was invisible. Global keyframes fix that without affecting other
// pages (name is namespaced under `nex-plane-flyover`).

import * as React from "react";
import type { ShopCoverContent } from "@/lib/nex-native/shop-cover-service";
import { BurgerMenu } from "@/app/nex-native/cover/_burger-menu";

const CREAM = "#F5F0DC"; // sealed STANDARD_COLOR_PALETTE · Cream
const CREAM_SOFT = "#FAF6E3";
const INK = "#1F2A1A";
const INK_MUTED = "#4B5468";

// Shared body-copy styles for the scrollable shipment narrative.
const copyParagraph: React.CSSProperties = {
  margin: "0 0 10px",
  fontSize: 13.5,
  lineHeight: 1.6,
  color: INK,
};
const sectionHeading: React.CSSProperties = {
  margin: "18px 0 6px",
  fontSize: 15,
  fontWeight: 900,
  letterSpacing: "0.02em",
  color: "var(--nex-accent, #F97316)",
};

export interface ShipmentCenterClientProps {
  /** Server-resolved shop cover content for X-Rated Tool Belts.
   *  Null when the business row is missing · BurgerMenu falls back
   *  to its mock defaults per field. */
  readonly content: ShopCoverContent | null;
}

/** Compute the next dispatch target — 14:00 Asia/Jakarta (WIB, UTC+7,
 *  no DST), Mon-Sat. If today's 14:00 has passed, roll to tomorrow;
 *  if the resulting day is Sunday, skip to Monday 14:00. */
function computeNextDispatch(now: Date): Date {
  const JAKARTA_TZ = "Asia/Jakarta";
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: JAKARTA_TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  })
    .formatToParts(now)
    .reduce<Record<string, string>>((acc, p) => {
      acc[p.type] = p.value;
      return acc;
    }, {});

  const y = Number(parts.year);
  const m = Number(parts.month);
  const d = Number(parts.day);
  const h = Number(parts.hour);
  const min = Number(parts.minute);
  const s = Number(parts.second);

  // Jakarta is UTC+7 year-round · today 14:00 WIB in UTC = 07:00 UTC.
  const buildWIB = (yy: number, mm: number, dd: number): Date =>
    new Date(Date.UTC(yy, mm - 1, dd, 7, 0, 0, 0));

  let target = buildWIB(y, m, d);
  const nowMs = now.getTime();
  // "Past 2pm Jakarta" when WIB wall-clock has crossed 14:00:00.
  const pastToday = h > 14 || (h === 14 && (min > 0 || s > 0));
  if (pastToday || target.getTime() <= nowMs) {
    target = new Date(target.getTime() + 24 * 60 * 60 * 1000);
  }
  // If the target day lands on Sunday in Jakarta, skip to Monday.
  const targetWeekday = new Intl.DateTimeFormat("en-US", {
    timeZone: JAKARTA_TZ,
    weekday: "short",
  }).format(target);
  if (targetWeekday === "Sun") {
    target = new Date(target.getTime() + 24 * 60 * 60 * 1000);
  }
  return target;
}

function pad2(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}

function NextDispatchCountdown(): React.JSX.Element {
  // Start with null so SSR renders a static placeholder and hydration
  // doesn't mismatch. Client replaces it with the live value on mount.
  const [nowMs, setNowMs] = React.useState<number | null>(null);
  React.useEffect(() => {
    setNowMs(Date.now());
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  let hh = "--";
  let mm = "--";
  let ss = "--";
  let dayLabel = "—";
  if (nowMs !== null) {
    const now = new Date(nowMs);
    const target = computeNextDispatch(now);
    const diff = Math.max(0, target.getTime() - now.getTime());
    const hours = Math.floor(diff / 3_600_000);
    const minutes = Math.floor((diff % 3_600_000) / 60_000);
    const seconds = Math.floor((diff % 60_000) / 1000);
    hh = pad2(hours);
    mm = pad2(minutes);
    ss = pad2(seconds);
    dayLabel = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Jakarta",
      weekday: "long",
    }).format(target);
  }

  return (
    <div
      aria-live="polite"
      style={{
        display: "inline-flex",
        flexDirection: "column",
        alignItems: "flex-start",
        gap: 6,
        padding: "10px 14px",
        background: "rgba(255, 253, 244, 0.95)",
        border: "1px solid rgba(31, 42, 26, 0.18)",
        borderRadius: 14,
        boxShadow: "0 12px 24px rgba(31, 42, 26, 0.12)",
        backdropFilter: "blur(6px)",
        WebkitBackdropFilter: "blur(6px)",
      }}
    >
      <span
        style={{
          fontSize: 10,
          fontWeight: 800,
          letterSpacing: "0.18em",
          textTransform: "uppercase",
          color: "var(--nex-accent, #F97316)",
        }}
      >
        Next Dispatch
      </span>
      <span
        style={{
          fontSize: 22,
          fontWeight: 900,
          fontVariantNumeric: "tabular-nums",
          letterSpacing: "0.02em",
          color: INK,
          lineHeight: 1,
        }}
      >
        {hh}:{mm}:{ss}
      </span>
      <span
        style={{
          fontSize: 10.5,
          color: INK_MUTED,
          lineHeight: 1.3,
        }}
      >
        {dayLabel} · 2pm WIB (Jakarta)
      </span>
    </div>
  );
}

export function ShipmentCenterClient({
  content,
}: ShipmentCenterClientProps): React.JSX.Element {
  return (
    <main
      data-nex-shipment-center
      style={{
        position: "absolute",
        inset: 0,
        background: `linear-gradient(180deg, ${CREAM_SOFT} 0%, ${CREAM} 55%, #EDE4C8 100%)`,
        overflow: "hidden",
        fontFamily:
          "Inter, ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif",
        color: INK,
      }}
    >
      {/* Global keyframes · plain <style> so the scoped keyframe-name
          mangling from styled-jsx can't strand the inline animation
          reference on the plane div. */}
      <style>{`
        @keyframes nex-plane-flyover {
          0% {
            left: -5%;
            top: 10%;
            transform: translate(-50%, -50%) scale(0.35);
            opacity: 0;
          }
          3.33% {
            opacity: 0.9;
          }
          15% {
            left: 40%;
            top: 9%;
            transform: translate(-50%, -50%) scale(0.75);
            opacity: 1;
          }
          23.33% {
            left: 70%;
            top: 8%;
            transform: translate(-50%, -50%) scale(1.0);
            opacity: 1;
          }
          29.33% {
            left: 95%;
            top: 8%;
            transform: translate(-50%, -50%) scale(1.3);
            opacity: 0.9;
          }
          33.33% {
            left: 115%;
            top: 7%;
            transform: translate(-50%, -50%) scale(1.6);
            opacity: 0;
          }
          33.34% {
            left: -5%;
            top: 10%;
            transform: translate(-50%, -50%) scale(0.35);
            opacity: 0;
          }
          100% {
            left: -5%;
            top: 10%;
            transform: translate(-50%, -50%) scale(0.35);
            opacity: 0;
          }
        }
        @keyframes nex-plane-flyover-fedex {
          0% {
            left: -5%;
            top: 9%;
            transform: translate(-50%, -50%) scale(0.35);
            opacity: 0;
          }
          3.33% {
            opacity: 0.9;
          }
          10% {
            left: 25%;
            top: 14%;
            transform: translate(-50%, -50%) scale(0.6);
            opacity: 1;
          }
          16.67% {
            left: 45%;
            top: 17%;
            transform: translate(-50%, -50%) scale(0.8);
            opacity: 1;
          }
          23.33% {
            left: 70%;
            top: 8%;
            transform: translate(-50%, -50%) scale(1.0);
            opacity: 1;
          }
          29.33% {
            left: 95%;
            top: 5%;
            transform: translate(-50%, -50%) scale(1.3);
            opacity: 0.9;
          }
          33.33% {
            left: 115%;
            top: 4%;
            transform: translate(-50%, -50%) scale(1.6);
            opacity: 0;
          }
          33.34% {
            left: -5%;
            top: 9%;
            transform: translate(-50%, -50%) scale(0.35);
            opacity: 0;
          }
          100% {
            left: -5%;
            top: 9%;
            transform: translate(-50%, -50%) scale(0.35);
            opacity: 0;
          }
        }
        @keyframes nex-plane-flyover-ups {
          0% {
            left: -5%;
            top: 12%;
            transform: translate(-50%, -50%) scale(0.35);
            opacity: 0;
          }
          3.33% {
            opacity: 0.9;
          }
          10% {
            left: 25%;
            top: 10%;
            transform: translate(-50%, -50%) scale(0.6);
            opacity: 1;
          }
          16.67% {
            left: 45%;
            top: 9%;
            transform: translate(-50%, -50%) scale(0.8);
            opacity: 1;
          }
          23.33% {
            left: 70%;
            top: 15%;
            transform: translate(-50%, -50%) scale(1.0);
            opacity: 1;
          }
          29.33% {
            left: 95%;
            top: 19%;
            transform: translate(-50%, -50%) scale(1.3);
            opacity: 0.9;
          }
          33.33% {
            left: 115%;
            top: 21%;
            transform: translate(-50%, -50%) scale(1.6);
            opacity: 0;
          }
          33.34% {
            left: -5%;
            top: 12%;
            transform: translate(-50%, -50%) scale(0.35);
            opacity: 0;
          }
          100% {
            left: -5%;
            top: 12%;
            transform: translate(-50%, -50%) scale(0.35);
            opacity: 0;
          }
        }
        @media (prefers-reduced-motion: reduce) {
          [data-nex-shipment-flyover],
          [data-nex-shipment-flyover-fedex],
          [data-nex-shipment-flyover-ups] {
            animation: none !important;
            left: 50% !important;
            top: 9% !important;
            transform: translate(-50%, -50%) scale(1) !important;
            opacity: 1 !important;
          }
          [data-nex-shipment-flyover-fedex] {
            top: 14% !important;
          }
          [data-nex-shipment-flyover-ups] {
            top: 20% !important;
          }
          [data-nex-shipment-globe] {
            animation: none !important;
          }
        }
        @keyframes nex-globe-spin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
      `}</style>

      {/* Horizon haze — soft band at the top so the plane reads as
          being far away when it first appears. */}
      <div
        aria-hidden
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          right: 0,
          height: "42%",
          background:
            "linear-gradient(180deg, rgba(255,255,255,0.55) 0%, rgba(255,255,255,0.15) 65%, transparent 100%)",
          pointerEvents: "none",
        }}
      />

      {/* Flyover stage — absolutely positioned so transforms don't
          disturb the surrounding page layout. Starts top-left just
          off-screen, flies horizontally across the header band and
          exits off the top-right edge. */}
      <div
        data-nex-shipment-flyover
        aria-hidden
        style={{
          position: "absolute",
          left: "-5%",
          top: "10%",
          width: "min(42%, 240px)",
          aspectRatio: "16 / 9",
          transformOrigin: "center center",
          transform: "translate(-50%, -50%) scale(0.35)",
          opacity: 0,
          willChange: "left, top, transform, opacity",
          animation:
            "nex-plane-flyover 24s cubic-bezier(0.4, 0.1, 0.6, 0.9) 0.3s infinite",
          backgroundImage: "url('/nex-native/shipment-center-plane.png')",
          backgroundSize: "contain",
          backgroundRepeat: "no-repeat",
          backgroundPosition: "center center",
          filter: "drop-shadow(0 18px 24px rgba(10, 20, 30, 0.25))",
        }}
      />

      {/* Second plane · FedEx cargo jet · enters 5s after the DHL
          jet, same left→right direction, slightly different path
          (gentle dip then rise) so the two reads as distinct
          aircraft rather than a repeating loop. */}
      <div
        data-nex-shipment-flyover-fedex
        aria-hidden
        style={{
          position: "absolute",
          left: "-5%",
          top: "9%",
          width: "min(42%, 240px)",
          aspectRatio: "16 / 9",
          transformOrigin: "center center",
          transform: "translate(-50%, -50%) scale(0.35)",
          opacity: 0,
          willChange: "left, top, transform, opacity",
          animation:
            "nex-plane-flyover-fedex 24s cubic-bezier(0.4, 0.1, 0.6, 0.9) 8.3s infinite",
          backgroundImage:
            "url('/nex-native/shipment-center-plane-fedex.png')",
          backgroundSize: "contain",
          backgroundRepeat: "no-repeat",
          backgroundPosition: "center center",
          filter: "drop-shadow(0 18px 24px rgba(10, 20, 30, 0.25))",
        }}
      />

      {/* Third plane · UPS cargo jet · enters 10s after DHL (same
          ~5s spacing between each plane). Same left→right direction,
          different path · climbs high mid-flight then descends to
          exit lower than the other two. */}
      <div
        data-nex-shipment-flyover-ups
        aria-hidden
        style={{
          position: "absolute",
          left: "-5%",
          top: "12%",
          width: "min(42%, 240px)",
          aspectRatio: "16 / 9",
          transformOrigin: "center center",
          transform: "translate(-50%, -50%) scale(0.35)",
          opacity: 0,
          willChange: "left, top, transform, opacity",
          animation:
            "nex-plane-flyover-ups 24s cubic-bezier(0.4, 0.1, 0.6, 0.9) 16.3s infinite",
          backgroundImage:
            "url('/nex-native/shipment-center-plane-ups.png')",
          backgroundSize: "contain",
          backgroundRepeat: "no-repeat",
          backgroundPosition: "center center",
          filter: "drop-shadow(0 18px 24px rgba(10, 20, 30, 0.25))",
        }}
      />

      {/* Next-dispatch countdown · sits under the top title, on the
          left side of the courier image. Targets 14:00 Asia/Jakarta
          (WIB), Mon-Sat · rolls to Monday on Sunday. */}
      <div
        style={{
          position: "absolute",
          left: "4%",
          top: "calc(30% - 105px)",
          zIndex: 2,
          transform: "scale(0.765)",
          transformOrigin: "top left",
        }}
      >
        <NextDispatchCountdown />
      </div>

      {/* Courier mascot · sits below the plane's flight path, pinned
          to the right side of the frame. Decorative; static. */}
      <div
        aria-hidden
        style={{
          position: "absolute",
          right: "4%",
          top: "calc(30% - 170px)",
          width: "min(48%, 260px)",
          aspectRatio: "3 / 4",
          backgroundImage:
            "url('/nex-native/shipment-center-courier.png')",
          backgroundSize: "contain",
          backgroundRepeat: "no-repeat",
          backgroundPosition: "center bottom",
          filter: "drop-shadow(0 16px 22px rgba(10, 20, 30, 0.22))",
          zIndex: 1,
          pointerEvents: "none",
        }}
      />

      {/* Shipment copy · scrollable body below the hero. Anchored by
          top: calc(30% + 200px) so it clears the courier image on
          phones AND desktops (courier bottom ≈ 30% + 180px worst
          case). Inner <main> keeps overflow:hidden so the burger
          trigger stays pinned top-right while this inner panel
          scrolls. Owner directive 2026-11-30 · rewritten X-Rated
          Belts shipment copy (manufacturer-direct · 6 days/week · air
          + sea · EXW · tracking handover · customs). */}
      <div
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          top: "calc(30% + 40px)",
          bottom: 0,
          overflowY: "auto",
          overflowX: "hidden",
          zIndex: 2,
          WebkitOverflowScrolling: "touch",
        }}
      >
        <div
          style={{
            padding:
              "4px 16px calc(env(safe-area-inset-bottom, 0px) + 28px)",
            maxWidth: 620,
            margin: "0 auto",
          }}
        >
          <article
            style={{
              background: "transparent",
              border: "none",
              borderRadius: 0,
              padding: 0,
              boxShadow: "none",
              color: INK,
              fontSize: 14,
              lineHeight: 1.6,
            }}
          >
            <p
              style={{
                margin: "0 0 14px",
                fontSize: 13,
                fontWeight: 800,
                letterSpacing: "0.04em",
                textTransform: "uppercase",
                color: INK,
                lineHeight: 1.35,
              }}
            >
              From our factory floor to your front door — we never stop
              moving.
            </p>

            <p style={copyParagraph}>
              Time is money. Every day your stock sits in a warehouse
              is a day it isn't on a jobsite earning for you. At X
              Rated Belts we treat dispatch like part of the craft —
              not an afterthought.
            </p>
            <p style={copyParagraph}>
              From the moment your belts come off the line our team is
              on them: boxed, booked, loaded and out the gate. We push
              hard to turn orders around so your deadline stays yours,
              not ours.
            </p>
            <p style={{ ...copyParagraph, fontWeight: 800 }}>
              Six days a week. Daily outbound shipments. Globally.
            </p>
            <p style={copyParagraph}>
              Quality products. Quick turnaround. Zero drama.
            </p>

            <h2 style={sectionHeading}>
              ✈️ Air Freight — Speed That Keeps You Ahead
            </h2>
            <p style={copyParagraph}>
              When the clock is the boss, air freight wins. Regular
              departures, daily cut-offs, flight-ready packing.
            </p>
            <p style={copyParagraph}>
              For many destinations we hand over goods that land on
              the international market in roughly{" "}
              <strong>7–10 days — sometimes faster</strong>. Transit
              times swing with destination, carrier schedule and
              customs, but our team's job is to make sure the delay
              never starts with us.
            </p>

            <h2 style={sectionHeading}>
              🚢 Sea Freight — Big Orders, Smarter Economics
            </h2>
            <p style={copyParagraph}>
              Stocking a shop? Filling a container? Running a
              distribution line? Sea freight is the economic play for
              bulk orders where cost-per-unit matters.
            </p>
            <p style={copyParagraph}>
              Weekly schedules, with typical transit around{" "}
              <strong>40–60 days</strong> depending on route, port and
              customs. Planning a bigger order? Talk to our team —
              we'll match the shipping method to your margins.
            </p>

            <h2 style={sectionHeading}>
              🏭 Manufacturer Direct — What You See Is What You Pay
            </h2>
            <p style={copyParagraph}>
              X Rated Belts is a manufacturer, not a middleman. Prices
              are quoted <strong>EXW (Ex Works)</strong> unless
              specifically agreed otherwise.
            </p>
            <p style={copyParagraph}>
              In plain English: the price covers your goods ready at
              our factory. Freight, insurance, import duties and
              destination charges are separate unless already written
              into your quote.
            </p>
            <p style={copyParagraph}>
              No surprises. No padded line items. Ask us up front and
              we'll walk you through every cost before a single box
              leaves the floor.
            </p>

            <h2 style={sectionHeading}>
              📍 Your Shipment. Your Tracking. Your Control.
            </h2>
            <p style={copyParagraph}>
              International shipping should be transparent. Period.
            </p>
            <p style={copyParagraph}>
              We prep the cargo. We dispatch it. The moment it leaves
              Indonesia and the agreed handover is complete, you get
              the shipping documents and the tracking details.
            </p>
            <p style={copyParagraph}>
              From there, you or your freight representative drive —
              following the shipment and talking directly with the
              carrier about its progress and destination arrangements.
            </p>
            <p style={{ ...copyParagraph, fontWeight: 800 }}>
              We get your goods moving. We hand you the tracking. You
              stay in the driver's seat all the way to the door.
            </p>

            <h2 style={sectionHeading}>🛃 Customs — How It Works</h2>
            <p style={copyParagraph}>
              Most small consignments cruise through routine customs
              processing. All international shipments, though, answer
              to the rules of the destination country.
            </p>
            <p style={copyParagraph}>
              Larger commercial orders may trigger extra paperwork —
              especially if your business isn't yet registered in the
              local customs or clearance system.
            </p>
            <p style={copyParagraph}>
              If customs or the carrier reaches out, respond fast to
              keep your shipment moving. We supply the dispatch
              documentation; import clearance, duties and taxes remain
              down to the rules of the receiving country.
            </p>

            <h2 style={sectionHeading}>
              🤝 The X Rated Belts Promise
            </h2>
            <ul
              style={{
                margin: "6px 0 10px",
                padding: "0 0 0 18px",
                color: INK,
                lineHeight: 1.55,
              }}
            >
              <li>Products made with care — every stitch, every rivet.</li>
              <li>Dispatch six days a week.</li>
              <li>Regular air-freight departures.</li>
              <li>Weekly sea-freight slots.</li>
              <li>A team ready to talk shipping when you need it.</li>
              <li>Dispatch documents and tracking handover you can act on.</li>
              <li>Manufacturer-direct pricing with nothing hidden.</li>
            </ul>
            <p style={copyParagraph}>
              We manufacture. We dispatch. Your business keeps moving
              — wherever on earth that happens to be.
            </p>

            <div
              style={{
                marginTop: 18,
                paddingTop: 16,
                borderTop: "1px solid rgba(31, 42, 26, 0.15)",
                textAlign: "center",
              }}
            >
              <div
                style={{
                  fontSize: 14,
                  fontWeight: 900,
                  letterSpacing: "0.12em",
                  textTransform: "uppercase",
                  color: "var(--nex-accent, #F97316)",
                }}
              >
                X Rated Belts
              </div>
              <div
                style={{
                  marginTop: 4,
                  fontSize: 12,
                  fontWeight: 800,
                  letterSpacing: "0.06em",
                  textTransform: "uppercase",
                  color: INK,
                }}
              >
                Manufactured in Indonesia · Dispatched to the World
              </div>
              <div
                style={{
                  marginTop: 6,
                  fontSize: 12,
                  fontStyle: "italic",
                  color: INK_MUTED,
                }}
              >
                Quality products. Fast turnaround. Business without
                borders.
              </div>
            </div>
          </article>
        </div>
      </div>

      {/* Page title removed per owner directive 2026-11-30 · the
          top header band is now just the plane flyover + burger
          trigger. */}

      {/* X-Rated Tool Belts shop drawer · self-positions its own
          black/orange round trigger at top: 12, right: 12 within the
          nearest positioned ancestor (this <main>). Tapping it
          slides the familiar shop drawer in from the right · same
          rows the user sees on the shop cover (Shipment Center row
          included · slug-gated 2026-11-30). */}
      <BurgerMenu
        ownerHandle={null}
        content={content}
        address={content?.address ?? null}
        shopUrl={content?.slug ? `/${content.slug}` : null}
      />
    </main>
  );
}
