# Avalan

## What This Is

A Saudi gift service. A sender pays, the recipient opens a note on WhatsApp and chooses where to spend it. For people in the Kingdom sending personal gifts, groups pooling for one, and companies rewarding staff.

## Core Value

A gift that is paid for reaches the person it was made out to, and everyone can see how long it lasts.

## Business Context

- **Customer**: Senders, shops and companies, all free
- **Revenue model**: Balances that expire unspent, 24 months after sending. Nothing else
- **Success metric**: Share of gifts claimed within 7 days
- **Strategy notes**: docs/PRD.md

## Requirements

### Validated

(None with real users. v1 is verified by tests only.)

### Active

See REQUIREMENTS.md.

### Out of Scope

- Cash-out, resale: barred for closed and restricted loops by SAMA
- Native apps: recipients arrive by link
- Real brand names before contracts: would claim partnerships that do not exist

## Context

Competitors: YouGotaGift (catalogue breadth, weak after-sale reviews), Resal (corporate and loyalty). Evidence and caveats in docs/PRD.md section 2.

## Constraints

- **Regulatory**: SAMA prepaid rules; no real money before the launch gates in PRD section 10
- **Tech stack**: TypeScript throughout; API must run on Node and inside a browser tab
- **Language**: Arabic first, RTL
- **Honesty**: all shops are labelled demo shops

## Key Decisions

| Decision | Rationale | Outcome |
|----------|-----------|---------|
| Double-entry ledger from day one | Retro-fitting money correctness is the expensive path | ✓ Good in tests |
| No recipient account | OTP failure is a known complaint in the category | ✓ Good in tests |
| Recipient can split across shops | Removes the "wrong shop" problem | ✓ Good in tests |
| Unclaimed gifts return at 90 days | Core promise | Reversed by the owner, 2026-12-25 |
| No fees; income only from expired balances | Owner's decision | ⚠️ Revisit: SAMA 2.15.6, and no income for 24 months |
| SQLite with plain SQL | One file, one process; port to Postgres before scale | ⚠️ Revisit |
| Same Hono app in browser (sql.js) for the demo | A shareable demo that runs the real code | ✓ Good in tests |

---
*Last updated: 2026-12-25 after v1 verification*
