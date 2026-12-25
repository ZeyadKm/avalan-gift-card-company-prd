# Avalan: product requirements

Version 1.0, 25 December 2026. Status: v1 built against sandbox providers; not ready to take real money (see [Launch gates](#10-launch-gates)).

Written from a one-line brief. Decisions I made on your behalf are marked **[A1]**, **[A2]** and so on, and listed in [section 11](#11-assumptions-to-confirm) so you can overturn them.

## 1. The product in one paragraph

Avalan sends money as a gift, to any phone in Saudi Arabia, over WhatsApp. The sender picks an amount and an occasion. The recipient opens a note engraved from their own name, then chooses which shop, or which few shops, to spend it in. The sender can watch it land, correct a wrong number, or take the money back until the moment a shop is chosen. If nobody ever claims it, the money returns by itself.

## 2. Why this can beat YouGotaGift

YouGotaGift opened in Saudi Arabia in 2014, is based in Dubai, and has been majority-owned by Japan's giftee since August 2024. Resal, from Jeddah, raised a reported $9m Series A in 2024 and now concentrates on corporate rewards and loyalty. Breadth of catalogue is their advantage, and a newcomer will not win on it.

What public reviews complain about is what happens *after* payment:

| Public complaint about YouGotaGift | Avalan's answer | Built |
|---|---|---|
| Card not received for more than 48 hours | Live status for every gift; SMS fallback when WhatsApp fails; alert to the sender | Yes |
| No reply when trying to change a gift's date | Sender changes number or date, resends or cancels without support | Yes |
| Verification code never arrived by SMS | Recipient needs no account and no code: a private link plus the last 4 digits of their phone | Yes |
| No refunds, returns or extensions (as stated on a reseller listing) | Full refund until the gift is claimed; automatic return after 90 days | Yes |

*Evidence quality: YouGotaGift's Trustpilot score was 2.5 from 54 reviews when searched on 25 December 2026. That is a small, self-selected sample. It shows what goes wrong, not how often. Interview 10 to 15 real senders before spending on marketing.*

Two features are culturally specific rather than corrective:

- **Qattah (قطّة).** Friends or colleagues chip in to one gift. Today this is a bank transfer and a spreadsheet in a WhatsApp group.
- **Eidiya.** One person sends many small gifts at once, each with its own name and amount.

## 3. Market

Published estimates for Saudi gift and incentive cards in 2026 disagree by a factor of nearly three: IMARC says $4.2bn, MarkWide $4.8bn, Mordor Intelligence $11.5bn. They define the market differently. Treat it as "billions, growing around 10 to 12% a year" and do not build a plan on any one figure. Mordor puts e-gift cards at 64% of the 2025 market.

## 4. Users

| Persona | Situation | What they need |
|---|---|---|
| **Noura**, 29, sender (primary) | 10pm, on her phone, cousin's graduation is tomorrow | Something that feels chosen, in under two minutes |
| **Abu Fahad**, 61, recipient | Gets an unexpected link on WhatsApp | To know it is real and who sent it, before tapping anything |
| **Reem**, 34, organiser | Collecting for a colleague's newborn | Everyone pays their own share, nobody chases |
| **Khalid**, HR, and **Maha**, finance | 180 staff gifts before Eid | A file in, errors caught, two-person approval, a tax invoice out |
| **Sami**, cashier | Queue of five people | A yes or no in seconds |
| **Avalan operations** | Any morning | Which gifts are stuck; do the books balance |

## 5. Goals and measures

North star: **gifts claimed within 7 days**, as a share of gifts sent. Targets are hypotheses to test, not forecasts.

| Measure | Target for the first 90 days |
|---|---|
| Claimed within 7 days | 75% |
| Delivered within 60 seconds of the due time | 98% |
| Median time from home page to paid | Under 2 minutes |
| Failed deliveries fixed by the sender without support | 80% |
| Recipients who later send a gift | 10% |
| Ledger imbalance | Always zero |

## 6. Scope

### In v1 (built)

1. **Send.** Occasion, amount SAR 25 to 5,000, one shop or open choice, message, 1 to 20 recipients, now or scheduled up to a year ahead in Riyadh time.
2. **Pay.** mada, Apple Pay, STC Pay and card through a sandbox adapter. No sender fee. Guest checkout.
3. **Deliver.** WhatsApp first, SMS on failure, alert to the sender if both fail, reminders on day 3 and 14.
4. **Receive.** Private link, last-4-digits check, engraved note, choose 1 to 3 shops, code with QR, thank-you note back.
5. **Track.** Status line, fix number, reschedule, resend, cancel with refund, automatic return at 90 days.
6. **Qattah.** Shared page, contributions, organiser sends, full refund to everyone if cancelled. Open for up to 90 days; refunded 14 days after closing if nobody sends it. The group sees progress in tenths, not the total, because an exact total gives away each share.
7. **Business.** Prepaid balance, CSV import with row-level errors, maker and approver, tax invoice with ZATCA QR payload, status report. An approver can correct a failed number, resend, or return a gift to the balance. A number that works cannot be changed, since that would redirect money two people approved. Failed deliveries are flagged on the company's page; there is no message to staff.
8. **Merchant.** Check and redeem a code, partial spend, settlement view.
9. **Operations.** Double-entry ledger with balance check, stuck gifts, settlement, audit log.

### Not in v1

| Left out | Why |
|---|---|
| Live payments, WhatsApp and SMS | Need contracts and credentials; the adapters are the seam |
| Native apps | Recipients arrive by link; an app adds a step |
| Physical cards, resale, cash-out | SAMA bars ATM withdrawal and bank transfer for closed and restricted loops |
| Loyalty points, referrals | Prove the core loop first |
| Real-time ZATCA clearance | Needs onboarding and a certificate; v1 prints the QR payload only |
| GCC expansion | Each country has its own issuing rules |

## 7. Business model [A1]

- **Shops pay** commission when a gift is spent, not when it is sold. Demo rates are 5 to 12%; real ones are negotiated.
- **Senders pay no fee.** ZATCA's e-commerce guideline treats selling a face-value voucher as outside VAT unless the price exceeds face value, so charging nothing extra is also the simplest tax position.
- **Businesses pay** a 2% service fee plus 15% VAT on the fee.
- **No breakage income from unclaimed gifts.** They return to the payer. This gives up revenue the industry usually keeps, in exchange for a promise competitors would find expensive to copy.

## 8. Functional requirements

Full list with IDs, stories and phase mapping: [`.planning/REQUIREMENTS.md`](../.planning/REQUIREMENTS.md). Stories with acceptance criteria: [`USER-STORIES.md`](USER-STORIES.md). Diagrams: [`FLOWS.md`](FLOWS.md).

## 9. Non-functional requirements

- **Money.** Integer halalas. Every movement is a balanced double entry inside the same transaction as the state change. Payment and redemption requests are idempotent. One charge funds one thing; a charge that funds nothing is refunded within minutes. The books are proved against cash taken and refunded, not only against our own promises.
- **Security.** Codes encrypted at rest and looked up by keyed hash; private links carry 128 bits of randomness; messages and links encrypted at rest; OTP, last-4 and till attempts are limited, and a link locks for good after 20 wrong guesses; names cannot carry links; staff actions that move money are logged.
- **Privacy (PDPL).** Recipient phones are used only to deliver the gift. They appear masked everywhere except to the person who entered them.
- **Language.** Arabic default and right to left; full English; both numeral styles accepted on input.
- **Accessibility.** WCAG 2.1 AA.

## 10. Launch gates

Nothing here is legal advice. Each gate needs a named owner and written sign-off before real money moves.

| Gate | What the source says | What to do |
|---|---|---|
| **SAMA: who issues** | The prepaid rules (BCT/15631, 2012, shown as in force) let only licensed banks issue, with SAMA's "no objection" per programme. Gift cards at one merchant or chain are closed loop; cards across a predefined group are restricted loop. | Take counsel on three structures: (a) shops issue their own cards and Avalan distributes, (b) a sponsoring bank issues, (c) a licensed payment institution. **v1 assumes (a) [A2].** Ask specifically about the open-choice gift and the qattah pot, because in both Avalan holds money before any shop's card exists. Also ask how the newer payment-services law interacts with these rules. |
| **SAMA: simple KYC limit** | Lighter KYC applies only to non-reloadable cards up to SAR 400, within a predefined merchant group. | Settle whether a SAR 5,000 gift is permitted. The ceiling is one configuration value. |
| **SAMA: expiry and refunds** | A summary of sections 2.4.5, 2.7.4 and 2.15 gives 2 years' validity for simple-KYC cards, a 14-day cooling-off refund, and reclaim of remaining balance. I did not read these sections verbatim. | Verify the text. v1 sets cards to 24 months. **Refund of an already claimed card is not built.** |
| **ZATCA** | Face-value voucher issue is not a supply; VAT falls due on redemption, by the shop. | Tax adviser to confirm commission and service-fee invoicing. Complete e-invoicing onboarding. |
| **PDPL** | Not researched for this document. | Privacy notice, hosting location, processor agreements, retention schedule. |
| **Providers** | None connected. | Payment provider with refunds and split settlement; WhatsApp business provider with approved Arabic templates; SMS sender ID. |
| **Shops** | None signed. Every shop in the app is invented. | Sign 8 to 12 across coffee, grocery, fashion, perfume, electronics and travel before launch. |

## 11. Assumptions to confirm

| ID | Assumption | If wrong |
|---|---|---|
| A1 | Revenue from shops and a 2% business fee; none from forgotten gifts | Pricing and the central promise change |
| A2 | Shops issue the cards; Avalan distributes | Affects contracts and licence, and the ledger's liability accounts |
| A3 | "Better" means what happens after payment, not a bigger catalogue | Roadmap order changes |
| A4 | Consumer first, business alongside | If business pays the bills, lead with phase 5 and add an API |
| A5 | Arabic name is أفالان | One line in the translation file |
| A6 | Web, not native apps | Adds a phase |
| A7 | A gift can be cancelled until it is claimed, even if already opened | Stricter option: until opened |

## 12. Risks

| Risk | Response |
|---|---|
| The issuing structure is refused | Settle this first; it is the only risk that ends the company |
| Shops prefer larger rivals | Pay on redemption, fast settlement, a share of qattah and Eidiya volume |
| Link looks like phishing | Message names the sender; the page never asks for card or bank details; verified WhatsApp sender |
| Stolen payment cards used to buy gifts | 3-D Secure, sender phone check, velocity limits (**velocity limits not built**) |
| Eid peak | Scheduled delivery spreads load; the queue is persistent, retried with growing gaps, and one failure never holds up the rest. **Not load tested** |

## Sources

[YouGotaGift on Trustpilot](https://nl.trustpilot.com/review/yougotagift.com?page=3) ·
[App Store reviews](https://apps.apple.com/us/app/yougotagift/id1003784085) ·
[Reseller terms](https://www.bitrefill.com/sa/en/gift-cards/mumzworld_com-sa/) ·
[CB Insights: Resal and YouGotaGift](https://www.cbinsights.com/compare/resal-vs-yougotagift) ·
[Mordor](https://www.mordorintelligence.com/industry-reports/saudi-arabia-gift-card-and-incentive-card-market) ·
[IMARC](https://www.imarcgroup.com/saudi-arabia-gift-card-incentive-card-market) ·
[MarkWide](https://markwideresearch.com/saudi-arabia-gift-card-and-incentive-card-market) ·
[SAMA rules](https://rulebook.sama.gov.sa/en/node/5126) and [section 2](https://rulebook.sama.gov.sa/en/entiresection/5144) ·
[ZATCA e-commerce guideline, section 5](https://zatca.gov.sa/en/HelpCenter/guidelines/Documents/Guideline-on-Electronic-Commerce-under-VAT-Provisions.pdf)
