# Plaintext caller audit · 2026-11-29

Owner-authorised 2026-11-29 under the revised mig 345 preflight work order §3.

## Context

Migration 345 (nex_message E2E encryption) was applied to sandbox
`kdstoyyeygcopkogqsyv` on 2026-11-13. The database now enforces a
plaintext-XOR-encrypted CHECK constraint
(`nex_message_shape_plaintext_or_encrypted`) and all 129 rows are
encrypted.

Separately, the application layer carries a triple-layer plaintext
freeze:

1. `isPlaintextFreezeOn()` (`src/lib/nex-native/peer-message-service.ts:638`)
   returns `true` unconditionally when `NODE_ENV !== "test"`.
2. `conversationService.postMessage` (`src/lib/nex-native/conversation-service.ts:104-125`)
   checks the freeze and throws `PlaintextFrozenError` before writing.
3. The DB CHECK rejects any plaintext-shaped row that reaches it.

This means: the six call sites below call `conversationService.postMessage`
with a plaintext `body`. In every non-test environment they throw
`PlaintextFrozenError` before touching the database. They are **dead
at runtime in production and in the sandbox** today, but they are a
footgun — anyone who weakens or removes `isPlaintextFreezeOn()` would
reactivate them against a CHECK constraint that will then reject the
row and surface a database error to the customer.

**This audit is the retirement plan.** Implementation is NOT in this
cycle.

## Classification (owner-directed · 2026-11-29)

Owner directive: *"Do not blindly delete or rewrite all six callers.
Classify each caller by purpose and dependencies. Business messages
must use the encrypted message service. Obsolete routes may be
removed with their dependent code and tests. Preserve existing user
journeys until replacements are verified. Do not weaken the plaintext
freeze. Do not silently remove NEX AI functionality or grant AI
permission to send business messages."*

Each of the six callers is classified into ONE of four buckets. The
bucket determines the retirement route · not a one-size rewrite.

| # | File:line | Bucket | Journey it serves today | Replacement available? |
|---|---|---|---|---|
| §1 | `chat/message/route.ts:151` | **Obsolete route** | Generic "send message" POST · superseded by `/chat/encrypted` | Yes · `sendEncryptedBusinessMessages` |
| §2 | `chat/visitor-first-message/route.ts:173` | **Genuine business messaging** | Anonymous visitor's first message to a merchant · live customer-acquisition surface | Not yet · depends on customer-details popup + `nex_business_customer` directory |
| §3 | `chat/nex-reply/route.ts` | **AI-related functionality** | Persists NEX AI assistant's reply into the business conversation | Not yet · requires owner decision on AI participation in business chat |
| §4 | `_actions.ts:1330` `postMessageAction` | **Composer-dependent** | No-JS fallback form-action send from the conversation page composer | Depends on JS-required composer decision |
| §5 | `_actions.ts:7834` banner-share | **Composer-dependent** (with genuine-business payload) | "Share banner with seller" server-action from a live banner surface | Depends on JS-required composer decision |
| §6 | `_actions.ts:8241` order-placed echo | **Genuine business messaging** (duplicated data) | Posts order summary into merchant↔customer chat after checkout · pure UX affordance today (errors swallowed) | Order data already exists on the order record; chat echo is optional |

**Bucket definitions and the rule each implies:**

- **Obsolete route (§1):** a direct superseded path exists; remove the
  route along with its callers and tests once client-side callers have
  been audited and migrated. Do NOT remove before the client-caller
  audit (§7 below) confirms zero live traffic — a surviving caller
  would get a hard 404, breaking a journey we can't see from the
  server alone.
- **Genuine business messaging (§2, §6):** customer-facing journey
  that must land in the merchant's inbox. MUST be rewired through
  `sendEncryptedBusinessMessages`. MUST NOT be deleted before the
  encrypted replacement is proven. The plaintext freeze protects the
  journey from leaking today; the replacement must preserve the
  journey (not just the code path).
- **AI-related functionality (§3):** owner product decision gates
  retirement. Do NOT silently remove. Do NOT grant AI permission to
  send business messages without an explicit owner decision. Three
  possible outcomes, each with costs documented in §3 below.
- **Composer-dependent (§4, §5):** retirement is coupled to the
  JS-required composer decision. Converting these to encrypted sends
  requires client-side encryption, which requires JS in the composer.
  The composer policy is unresolved.

## Call sites

### 1 · `src/app/api/nex-native/chat/message/route.ts:151`

| | |
|---|---|
| **Classification** | **Obsolete route** · the same journey is now served by `/api/nex-native/chat/encrypted` which already fans out via `sendEncryptedBusinessMessages` |
| Trigger | POST `/api/nex-native/chat/message` (visitor or signed-in customer send) |
| Payload | `{ conversation_id, sender_account_id, body }` |
| Follow-on effects | Rate-limit decrement, NEX-022 install-eligibility mark, NEX AI reply enqueue |
| Runtime status | DEAD · throws `PlaintextFrozenError` before DB |
| Correct target | `sendEncryptedBusinessMessages` via `/api/nex-native/chat/encrypted` |
| Dependencies to preserve | Rate-limit + NEX-022 install-eligibility + NEX AI reply enqueue · all three must either (a) survive on the encrypted route or (b) be replicated there before this route is removed |
| Retirement action | Two-step: (1) audit live client callers (`grep -r '"/api/nex-native/chat/message"' src/`, logs for last 30 days once instrumented · see §recommended sequence) · (2) once zero callers remain, delete the route file + its tests · do NOT delete before step (1) completes |
| Consequence of premature delete | Any surviving client receives a hard 404 · broken journey we cannot see from the server alone |
| Consequence of keeping | No plaintext risk (freeze + CHECK), but a dead code path remains that could be reactivated by a future freeze-removal mistake |
| Risk if freeze lifted | DB CHECK would reject every write · customer sees send-failed error. No silent plaintext leak. |

### 2 · `src/app/api/nex-native/chat/visitor-first-message/route.ts:173`

| | |
|---|---|
| **Classification** | **Genuine business messaging** · anonymous visitor's first message to a merchant · load-bearing customer-acquisition surface |
| Trigger | POST from the anonymous-visitor first-message flow |
| Payload | `{ conversation_id, sender_account_id, body }` |
| Follow-on effects | Creates conversation + participants if missing, then posts first message |
| Runtime status | DEAD · throws before DB |
| Journey today | Broken (freeze returns user-visible error). Visitor cannot send a first message via this route under current freeze. Replacement path is the only way to restore this journey. |
| Correct target | New route integrating customer-details popup + identity doctrine (2026-11-29) + encrypted send via `sendEncryptedBusinessMessages`. This route's purpose is fulfilled by the popup path. |
| Dependencies to preserve | The customer-acquisition journey itself (visitor → asks question → merchant inbox receives). Conversation + participants creation. NEX-022 install-eligibility mark. |
| Retirement action | Replace, do not just delete. Sequence: (a) `nex_business_customer` v3 applied · (b) customer-details popup built · (c) new encrypted first-message route built that uses popup identity · (d) existing visitor-first-message route redirects or returns a clear migrated-away response · (e) once zero client callers remain, delete. |
| Blocker to retirement | `nex_business_customer` directory (v3 drafted, not applied) · customer-details popup not yet built · identity-recovery flow not yet built. |
| Consequence of premature delete | Visitor journey has NO replacement path · broken customer-acquisition surface · directly contradicts owner's "preserve existing user journeys until replacements are verified" instruction. |
| Consequence of keeping (until replacement) | Zero plaintext risk · user-visible send-failure UX remains · acceptable interim because freeze + CHECK is defence-in-depth. |
| Risk if freeze lifted | Same as §1 — DB rejects write. |

### 3 · `src/app/api/nex-native/chat/nex-reply/route.ts:21` (import), line ~60 call

| | |
|---|---|
| **Classification** | **AI-related functionality** · NEX AI assistant participation in business chat |
| Trigger | POST `/api/nex-native/chat/nex-reply` (NEX AI assistant reply persistence) |
| Payload | AI-generated reply posted as a NEX-sender message |
| Follow-on effects | None material — reply becomes visible to participants via `listMessages` |
| Runtime status | DEAD · throws before DB |
| Journey today | Broken (AI reply never lands). Any UI element that waits for an AI reply receives none. |
| Owner decision required | Should NEX AI participate in customer↔merchant business chat at all? This is a product decision, not an engineering one. The three possible answers each have different engineering consequences (below). |
| Dependencies to preserve | If AI retained · the user-visible reply arrival; if removed · any UI affordance that references AI help in business chat (search these before any removal). |
| Retirement action | GATED on owner product decision. See "Owner decision #1 · NEX AI participation" at the bottom of this doc for the three options and their engineering consequences. Do NOT silently remove · do NOT grant AI permission to send business messages without an explicit owner decision. |
| Blocker to retirement | Owner product decision. |
| Risk if freeze lifted | DB rejects AI replies · customer sees no assistant reply. |

### 4 · `src/app/nex-native/_actions.ts:1330` — `postMessageAction`

| | |
|---|---|
| **Classification** | **Composer-dependent** · no-JS fallback for the conversation-page composer |
| Trigger | Legacy server-action form submit from the plain conversation page |
| Payload | `{ conversation_id, sender_account_id, body }` |
| Follow-on effects | `markInstallEligible()` (NEX-022 install gate) |
| Runtime status | DEAD · throws before DB |
| Journey today | Broken for any user with JS disabled or any flow that uses the form-action fallback. Users with JS enabled hit the encrypted client path and are unaffected. |
| Architectural constraint | Client-side encryption requires JavaScript. A no-JS form submit is architecturally incompatible with E2E encryption · plaintext hits the server unavoidably. There is no "encrypted server-action" option. |
| Owner decision required | Does NEX support no-JS composer, or is JS required for messaging? See "Owner decision #2 · JS-required composer" at the bottom of this doc. |
| Dependencies to preserve | `markInstallEligible()` NEX-022 install gate · the composer UI itself · any surface that still renders a `<form action>` posting here. |
| Retirement action | GATED on composer decision. If JS-required: remove this action + its `<form>` emitters + their tests. If no-JS supported: cannot encrypt and this action must stay dead behind the freeze (never un-freeze) — effectively telling no-JS users their messages won't send, which is a product problem. |
| Blocker to retirement | Owner composer-policy decision. Separately: full inventory of `<form>` elements posting to this action (search before any removal). |
| Risk if freeze lifted | DB rejects · user sees server-action error page (worse UX than route failure). |

### 5 · `src/app/nex-native/_actions.ts:7834` — banner-share chat

| | |
|---|---|
| **Classification** | **Composer-dependent** (with genuine-business payload) · server-action-triggered first message from a banner-share UI |
| Trigger | "Share banner with seller" action from a live banner |
| Payload | Pre-templated body `Hello · I'm reaching out about your live banner: …` |
| Follow-on effects | `markInstallEligible()` |
| Runtime status | DEAD · throws before DB, caught in try/catch and redirected with `e=share_failed` |
| Journey today | Broken (user redirected with `e=share_failed`). No plaintext leak. UX is poor but surfaces the failure. |
| Dependencies to preserve | The banner-share user journey itself (banner → tap share → merchant inbox receives). `markInstallEligible()` NEX-022 install gate. |
| Correct target | Move the UI from server-action form submit into the encrypted-client flow, same pattern as §2's replacement. Encryption still requires JS because the device-key encrypt must happen in the browser. |
| Retirement action | GATED on composer decision (§4). Then rewire the banner-share UI to the client-side encrypted send. The server action can be removed once the new UI is proven. |
| Blocker to retirement | Composer decision (same as §4) · banner-share UI client component needed. |
| Consequence of premature delete | Banner-share journey loses its endpoint entirely · tap-share button silently fails or 404s. |
| Risk if freeze lifted | Caught error · user redirected with error flag. |

### 6 · `src/app/nex-native/_actions.ts:8241` — order-placed chat echo

| | |
|---|---|
| **Classification** | **Genuine business messaging** (duplicated data) · post-order confirmation surfaced in chat for UX continuity |
| Trigger | Order placement — posts an order-summary message into the customer↔merchant conversation |
| Payload | `Order placed · {product} · {currency} {price}\nOrder id: {prefix}\n{payment line}\n{optional buyer note}` |
| Follow-on effects | None — wrapped in try/catch that swallows errors silently (comment: "non-fatal · the order exists · the message is a UX affordance") |
| Runtime status | DEAD · throws before DB, silently swallowed · customer never sees an order-echo message |
| Journey today | Broken but silent · order still succeeds (the order record is authoritative); chat echo never appears. User-visible effect: no chat row confirming the order. |
| Note on data sensitivity | The order echo re-states data already stored on the authoritative `nex_order` record (which the merchant has direct access to). The echo is a chat-UX convenience, not a privileged data path. |
| Correct target | Either (a) rewire through `sendEncryptedBusinessMessages` to restore the UX, or (b) replace with a dedicated order-link row shape (new table or `nex_message` system variant with its own CHECK contract — note: a new CHECK contract touching `nex_message` is outside current scope), or (c) accept no chat echo and surface via order-status UI only. |
| Dependencies to preserve | The authoritative order record (untouched regardless). |
| Retirement action | GATED on UX decision only (no owner-decision required for correctness · the journey is already silently broken). Suggested without approval: (a) is the lowest-risk restoration. (b) is architectural work. (c) is the cheapest. |
| Blocker to retirement | UX decision on whether the in-chat order echo is worth the engineering lift. |
| Risk if freeze lifted | Silent swallow continues · customer still sees no echo. |

## Owner decision #1 · NEX AI participation in business chat

**Affected caller:** §3 only · `src/app/api/nex-native/chat/nex-reply/route.ts`.

**What this route does today:** persists an AI-generated reply as a
message row in a customer↔merchant conversation. Today it throws
before touching the DB (freeze).

**What the owner must decide:** should NEX AI continue to send
messages into customer↔merchant business conversations?

Three possible outcomes and their engineering consequences:

### Option 1 · AI continues · AI replies encrypted end-to-end

- NEX AI needs a dedicated device key pair (public key stored in
  `nex_account_device_key`, private key held in a trusted server-side
  key vault, NOT in `nex_account_device_key`).
- The route becomes a thin wrapper around `sendEncryptedBusinessMessages`
  using the AI's device key as the sender.
- Participants' recipient devices decrypt AI messages exactly like any
  other message. UX unchanged for recipients.
- Engineering lift: moderate (key management is the hard part, not the
  message plumbing).
- Preserves: AI business-chat participation · plaintext freeze · DB
  CHECK contract.
- Does NOT grant the AI permission to send plaintext business messages.

### Option 2 · AI continues · AI replies as a non-encrypted "system" shape

- Requires extending the `nex_message_shape_plaintext_or_encrypted`
  CHECK contract to accept a third shape (e.g. `system`).
- Opens a plaintext leak surface: any bug that mis-classifies a
  customer message as `system` writes plaintext.
- **Recommended against** — weakens the plaintext seal; outside the
  defence-in-depth posture mig 345 established.
- Not proposed as the default retirement path.

### Option 3 · AI removed from business chat

- Delete `src/app/api/nex-native/chat/nex-reply/route.ts` + its tests.
- Audit and remove any UI surface that invokes the AI reply flow
  BEFORE the route is removed (grep: `nex-reply`, `/api/nex-native/chat/nex-reply`).
- Does NOT remove NEX AI anywhere else — only from business chat.
- UX change: customers never see an AI assistant reply inside a
  merchant conversation.

**Consequence of no decision:** §3 stays dead. No AI replies. No
plaintext risk. The feature is effectively absent today and will
remain so.

## Owner decision #2 · JS-required composer

**Affected callers:** §4 and §5 · `_actions.ts:1330` postMessageAction
and `_actions.ts:7834` banner-share. Possibly adjacent `<form action>`
emitters (not yet inventoried · would be done before any removal).

**What these actions do today:** server-action form submits from
composer surfaces. Today both throw before DB (freeze); §5 is
additionally caught and redirects with an error flag.

**Why this is an owner decision:** end-to-end encryption requires
client-side (browser) encryption because the private device keys
never leave the client. A no-JS form submit cannot encrypt before the
payload hits the server · the server would see plaintext, which the
freeze now blocks. Therefore:

- **Option A · JS required for messaging.** Remove `<form action>`
  composers · require JS to send messages (which is how the encrypted
  path already works). Delete §4 and §5 along with their emitter
  `<form>` elements and tests. Users with JS disabled cannot send
  messages — an explicit product stance.
- **Option B · No-JS composer supported.** §4 and §5 cannot be
  rewired to encrypted sends. They must stay dead under the freeze
  forever. Users on no-JS clients receive a send-failure UX
  indefinitely, which is itself a broken journey.

**Dependencies in both cases:**

- `markInstallEligible()` NEX-022 install gate must survive (it hooks
  on message-send; the encrypted path must call it too — verify).
- Banner-share UI (§5) needs a client-component replacement if
  Option A is chosen.

**Inventory required before acting on either option:** grep
`<form action={postMessageAction}` and whatever symbol the banner-share
action is exported as, to find every emitter. No removals before the
inventory is complete.

**Recommendation (for review only, not policy):** Option A aligns with
the sealed 2026-11-29 customer-acquisition doctrine which already
assumes a JS-capable client (popup, device-key gen in browser).
Option A is the lower-risk path. The owner may still reject this.

## Shared concerns across all six

- **None of these leaks plaintext in prod today.** The freeze + CHECK combo makes every write fail safely before it can touch the DB.
- **All six degrade UX silently or loudly** — either the user sees a send-failed error (§1, §2, §3, §4, §5) or the feature silently no-ops (§6). This is the real product harm today, not a security leak.
- **The plaintext freeze is not weakened by anything in this plan.** Every proposed retirement either (a) replaces the plaintext path with an encrypted one or (b) removes an obsolete path · neither relaxes the freeze or the DB CHECK.
- **No caller is deleted blindly.** Every deletion is gated on either a replacement journey being proven OR a live-caller inventory showing zero traffic.

## Retirement prerequisites (owner-directive derived)

Per the 2026-11-29 directive — "Preserve existing user journeys
until replacements are verified" — the retirement sequence is
constrained by these prerequisites, in dependency order:

| # | Prerequisite | Unblocks | Status |
|---|---|---|---|
| P1 | `nex_business_customer` v3 applied to sandbox | §2 replacement path | v3 drafted · NOT approved for apply |
| P2 | Customer-details popup built (name + email + phone capture) | §2 replacement path | Not started |
| P3 | Identity-recovery flow built (existing email/phone → secure recovery, not silent duplicate) | §2 replacement path | Not started |
| P4 | Live-caller inventory (grep + 30-day logs of each route) | §1, §4, §5 deletions | Instrumentation is the first substep (see sequence step 1 below) |
| P5 | Owner decision #1 · NEX AI participation | §3 retirement | Awaiting owner |
| P6 | Owner decision #2 · JS-required composer | §4 + §5 retirement | Awaiting owner |
| P7 | UX decision on in-chat order echo | §6 retirement | Awaiting owner (low urgency) |

## Recommended retirement sequence

1. **(Non-blocking, low-risk)** Add server-side observability events
   at each of the six call sites so live traffic is visible if any
   still reaches them. No functional change. Builds P4 evidence.
2. **After P1 + P2 + P3 (directory + popup + recovery)** replace §2
   with the new encrypted first-message route. Keep the old
   `visitor-first-message` route behind a redirect or an explicit
   "migrated · please update client" response until P4 shows zero
   live callers, then delete it + its tests.
3. **After P4 shows zero traffic to §1** delete §1 + its tests.
4. **After P6 (composer decision)** · if Option A: convert §4 + §5
   to client-side encrypted sends · replace `<form action>` emitters
   with client components · then delete the server actions + their
   tests. If Option B: leave §4 + §5 dead under the freeze
   permanently and document the limitation.
5. **After P5 (AI decision)** · Option 1 or 3 from "Owner decision
   #1". Never Option 2 without separate approval.
6. **After P7 (order-echo UX decision)** · implement the chosen
   option for §6.
7. **Only once all six are retired AND the live-caller inventory
   confirms the `conversationService.postMessage` surface has no
   remaining business callers** · retire `postMessage` itself and
   downgrade `isPlaintextFreezeOn()` to a dev-only `console.warn`
   (not `throw`), with the DB CHECK remaining as the sole defence-in-
   depth. This step is NOT currently authorised and is listed for
   completeness only.

## Explicit non-decisions in this audit

- Does NOT remove or weaken `isPlaintextFreezeOn()`.
- Does NOT delete any route or action in this cycle.
- Does NOT change the CHECK constraint.
- Does NOT silently remove NEX AI functionality.
- Does NOT grant NEX AI permission to send business messages.
- Does NOT resolve the JS-required composer question.
- Does NOT authorise any commit, push, or migration.

## What this audit is asking the owner for

Two product decisions, each documented with its affected callers,
engineering consequences and recommended path above:

1. **Owner decision #1 · NEX AI participation in business chat**
   (affects §3). Three options · Option 2 recommended against ·
   Options 1 and 3 both acceptable.
2. **Owner decision #2 · JS-required composer** (affects §4, §5,
   and shapes §2's replacement UI). Two options · Option A aligns
   with the sealed 2026-11-29 customer-acquisition doctrine.

Plus one lower-urgency UX decision:

3. In-chat order-echo (§6) · three options outlined · no owner
   decision strictly required (journey already silently broken).

Author: prepared for owner review 2026-11-29 under revised preflight
work order §3. Classification tightened 2026-11-29 per owner
directive "classify each caller by purpose and dependencies."
