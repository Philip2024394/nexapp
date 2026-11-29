# Identity decisions · unsealed options for owner review · 2026-11-29

Companion to the 2026-11-29 customer-acquisition doctrine
(memory-indexed feedback entry
`feedback_nex_customer_acquisition_architecture_2026_11_29.md`).

## Status

**UNSEALED.** None of the options below are approved policy. The
sealed doctrine covers the overall shape of customer acquisition
(browse → Ask Question / Checkout → sheet → NEX account → encrypted
chat → install invitation). It explicitly left three sub-questions
open:

1. OTP timing — when do we require the one-time code?
2. Bot-gate provider — Turnstile / hCaptcha / something else?
3. Existing-identity recovery — UI copy and journey?

Owner directive 2026-11-29: *"Present the available implementation
choices and consequences for owner decision. Do not turn previous
assistant recommendations into approved policy."*

This document presents options with engineering consequences. **No
option is marked as approved, recommended policy, or default.** Where
an engineering trade-off is clearly asymmetric the asymmetry is
flagged so the owner can weigh it — the asymmetry is not itself a
decision.

---

## Question 1 · OTP timing

**What this decides:** at what point in the customer-acquisition
flow does NEX require the user to prove control of the email or
phone they entered.

**Universal rules that apply regardless of option** (from the sealed
doctrine):
- Email is required on both Ask Question and Checkout.
- Phone is required on both.
- Device keys are generated in the browser · private key never
  leaves the device.
- Rate-limit + bot-gate + abuse monitoring apply before any send.

### Option 1A · OTP required before the merchant sees anything

The customer enters name + email + phone + question. NEX sends an
OTP to email (and/or phone). The customer must enter the OTP before
the enquiry reaches the merchant's inbox.

| Aspect | Consequence |
|---|---|
| Merchant inbox cleanliness | Highest · every enquiry comes from a verified channel |
| Abuse resistance | Highest · bots that don't own the mailbox cannot deliver |
| Conversion (customer completes journey) | Lowest · OTP step is the single largest drop-off point in onboarding funnels across the industry |
| Journey continuity if the customer closes the tab mid-OTP | Enquiry lost unless we persist the draft encrypted-at-rest |
| Build complexity | Medium · need draft persistence + OTP verify + re-entry path |
| Cost (OTP sends per enquiry) | Highest · pays per attempt even if abandoned |

### Option 1B · Enquiry sent immediately · OTP required before reply/install

Enquiry is dispatched to the merchant inbox without OTP. OTP gates
the next step: receiving the merchant's reply, continuing the
conversation, or accepting the install invitation.

| Aspect | Consequence |
|---|---|
| Merchant inbox cleanliness | Lower · bots can land messages |
| Abuse resistance | Depends entirely on bot-gate (Q2) quality |
| Conversion | Higher · customer sees "sent" affordance before friction |
| Journey continuity | Better · no mid-OTP abandonment of enquiry |
| Build complexity | Medium · OTP gating lives on the merchant-reply side |
| Cost | Lower · only send OTP when the customer returns |

### Option 1C · Per-action OTP (contextual)

OTP is required only when the action has a cost or risk threshold:
checkout (always), posting a public review (yes), sending a chat
(no, if bot-gate passes), etc.

| Aspect | Consequence |
|---|---|
| Merchant inbox cleanliness | Medium · chat is low-friction, checkout is gated |
| Abuse resistance | Depends on which actions are OTP-gated AND bot-gate (Q2) |
| Conversion | Highest · zero friction on the first message · only pay the OTP cost when it matters |
| Journey continuity | Best · each action is self-contained |
| Build complexity | Highest · per-action policy table + enforcement at each action |
| Cost | Lowest · OTP only where it matters |

### Engineering asymmetry (not a decision)

Option 1A is strictly the most expensive and lowest-converting of
the three. It is also the strictest against bots. Options 1B and 1C
both lean on the bot-gate (Q2) to carry the abuse-resistance load.
If Q2 resolves to a strong provider, 1B and 1C become more
defensible; if Q2 resolves to a weaker provider, 1A's conversion
cost may be unavoidable.

Options 1B and 1C differ mostly in build complexity and whether the
owner wants a single global OTP policy (1B) or a per-action one (1C).

**No option is marked approved.** Owner decision required.

---

## Question 2 · Bot-gate provider

**What this decides:** the invisible / near-invisible bot check that
runs before any enquiry is accepted. Protects against
credential-stuffing, enquiry spam, and automated account creation.

### Option 2A · Cloudflare Turnstile

| Aspect | Consequence |
|---|---|
| Cost | Free for the volumes NEX will see at launch |
| User friction | Near-invisible for legitimate humans · occasional challenge |
| Privacy posture | Cloudflare-hosted · Cloudflare already in the deployment stack (nexapp runs on Cloudflare Workers) |
| Integration complexity | Low · widget + server verify endpoint |
| Vendor lock-in | Low · Turnstile tokens are opaque; swap-out requires UI + server change but no DB coupling |
| Known gaps | Cloudflare documents residual false-negatives for well-funded bot farms · same for all providers in this class |

### Option 2B · hCaptcha

| Aspect | Consequence |
|---|---|
| Cost | Free tier available · paid tier for higher volumes and no vendor branding |
| User friction | Can be visible (image challenges) more often than Turnstile · recent improvements but still a recognisable brand |
| Privacy posture | hCaptcha positions as a privacy-preserving alternative to reCAPTCHA · separate operator from Cloudflare |
| Integration complexity | Low · widget + server verify endpoint |
| Vendor lock-in | Low |
| Known gaps | Same class limitations as Turnstile |

### Option 2C · Self-hosted (e.g. Altcha, FriendlyCaptcha self-hosted)

| Aspect | Consequence |
|---|---|
| Cost | Infrastructure cost only |
| User friction | Varies by implementation · pure proof-of-work is invisible but weaker against patient bots |
| Privacy posture | Strongest · no third-party data flow at all |
| Integration complexity | Highest · operate the service ourselves |
| Vendor lock-in | None |
| Known gaps | Less battle-tested than Turnstile/hCaptcha at scale |

### Option 2D · No dedicated bot-gate · rely on rate-limit + behaviour heuristics

| Aspect | Consequence |
|---|---|
| Cost | Zero external · internal detection costs only |
| User friction | Zero |
| Abuse resistance | Weakest · motivated attackers trivially bypass IP-based rate limits via rotating proxies |
| Integration complexity | Lowest at launch · highest in long run (detection engineering is open-ended) |

### Engineering asymmetry (not a decision)

Option 2D is strictly weaker than 2A–2C on abuse resistance at
comparable or worse long-run cost. It is called out for
completeness, not because it is on equal footing.

Options 2A, 2B, 2C are broadly comparable in abuse resistance for a
new-launch product. 2A has the lowest integration friction given
that Cloudflare is already in the stack. 2C has the strongest
privacy posture. 2B sits between.

**No option is marked approved.** Owner decision required.

---

## Question 3 · Existing-identity recovery UI copy + journey

**What this decides:** what the customer sees when they enter an
email or phone that already belongs to a NEX account (from any shop
or country). The sealed doctrine requires "secure recovery, not
silent duplicate" · the shape of that recovery is unsealed.

**Universal rules that apply regardless of option:**
- Must NOT silently create a duplicate account.
- Must NOT leak account-existence to a stranger who guesses an
  email (this is a known enumeration risk).
- Must preserve the customer's current intent (they tried to send
  an enquiry or check out · they should end up doing that).

### Option 3A · Neutral message · "If this email is already with NEX we've sent a sign-in link"

Copy approximately: *"If **email@example.com** already has a NEX
account, we've sent a sign-in link. Check your inbox. Otherwise,
we'll create your account now."*

| Aspect | Consequence |
|---|---|
| Enumeration resistance | Highest · identical response whether or not the email exists |
| Customer clarity | Medium · the customer doesn't know for sure whether they have an account until they check |
| Intent preservation | Requires the sign-in link to resume the pending enquiry (deep-link into the draft + encrypted dispatch) |
| Build complexity | Medium · signed resumption token + draft persistence |

### Option 3B · Explicit recognition · "Welcome back · sign in to continue"

Copy approximately: *"We recognise this email · you already have a
NEX account. Sign in to send your question to X-Rated Tool Belts."*

| Aspect | Consequence |
|---|---|
| Enumeration resistance | Lowest · directly confirms account existence to anyone who enters the email |
| Customer clarity | Highest · no ambiguity |
| Intent preservation | Easier · the sign-in button carries the intent token |
| Build complexity | Lower |

### Option 3C · Hybrid · explicit for signed-in domains, neutral for unknown

Logged-in-adjacent signals (cookie from prior session, device-key
match) reveal the account explicitly. Cold entry (first-ever
browser, no cookies) uses the neutral 3A copy.

| Aspect | Consequence |
|---|---|
| Enumeration resistance | High for cold entry · lower when any device signal is present |
| Customer clarity | High for returning customers · medium for cold |
| Intent preservation | Same mechanics as 3A |
| Build complexity | Highest · two code paths and the signal-quality decision |

### Phone-specific sub-question

Phone recovery (SMS link vs voice OTP vs push to known device) is a
nested decision inside 3A/3B/3C. Not resolved here. Flagged because
any option above assumes an email-only recovery path by default;
phone-primary users (common in Indonesia market) may need a
different surface.

### Engineering asymmetry (not a decision)

3B is the lowest-friction and lowest-security option · it leaks
account existence. 3A is the industry-standard neutral pattern used
by most consumer identity systems. 3C is more work than 3A for
marginal additional clarity to returning users.

**No option is marked approved.** Owner decision required.

---

## What this doc explicitly does NOT do

- Does NOT pick a timing for OTP.
- Does NOT pick a bot-gate provider.
- Does NOT pick recovery copy.
- Does NOT reclassify earlier assistant recommendations as approved
  policy. Earlier notes that said "approved subject to security
  testing" were assistant-level framing; this document supersedes
  them and treats all three questions as awaiting owner decision.
- Does NOT authorise build of any of the surfaces discussed
  (popup, OTP form, bot-gate integration, recovery journey).
- Does NOT touch Supabase, authorise a migration, or change any
  frozen seal.

## Dependencies on these decisions

Blocking downstream work:

| Downstream item | Depends on |
|---|---|
| Build customer-details popup (task #3) | Q1 (OTP timing shapes the sheet's flow) · Q2 (bot-gate widget placement) · Q3 (recovery branch rendering) |
| Secure new-account creation + recovery (task #4) | All three |
| Plaintext-caller §2 replacement (encrypted first-message route) | Requires #3 which requires these decisions |
| NEX install invitation after first interaction (task #9) | Q1 if "first interaction" is defined as "after OTP" |

Nothing downstream of these decisions can be built without the
owner's choice on at least Q1 and Q3. Q2 can be stubbed with any
provider in the three "Option 2A/2B/2C" range without rework later,
provided the stub is behind a single `verifyBotToken()` interface.

---

Author: prepared for owner review 2026-11-29 under revised preflight
work order §4. All three questions remain unsealed and awaiting
owner decision.
