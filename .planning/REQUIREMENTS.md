# Requirements: Avalan

**Defined:** 2026-12-25
**Core Value:** A paid gift reaches the person it was made out to, and everyone can see how long it lasts.

## v1 Requirements

### Foundation

- [x] **FND-01**: Every money movement is a balanced double entry in integer halalas (US-24)
- [x] **FND-02**: Arabic RTL default and full English, switchable on every page
- [x] **FND-03**: Payment and messaging sit behind sandbox adapters

### Send

- [x] **SEND-01**: Sender can order a gift by occasion, amount, person and message (US-01)
- [x] **SEND-02**: Sender can leave the shop open or choose one (US-02)
- [x] **SEND-03**: Sender can schedule in Riyadh time (US-03)
- [x] **SEND-04**: Sender can include up to 20 recipients in one payment (US-04)
- [x] **SEND-05**: Guest payment is idempotent and recoverable (US-05)

### Track

- [x] **TRK-01**: Sender sees the status of each gift (US-06)
- [x] **TRK-02**: Sender can change number, reschedule, resend (US-07)
- [x] **TRK-03**: Sender can cancel for a full refund until claimed (US-08)
- [x] **TRK-04**: Unclaimed gifts trigger reminders, then expire 24 months after sending (US-09)
- [x] **TRK-05**: Sender can sign in by phone to see past gifts (US-10)

### Receive

- [x] **RCV-01**: Recipient sees the sender first and verifies with last 4 digits (US-11)
- [x] **RCV-02**: Recipient splits across 1 to 3 shops (US-12)
- [x] **RCV-03**: Recipient can return to codes, QR and balance (US-13)
- [x] **RCV-04**: Recipient can thank the sender (US-14)

### Qattah

- [x] **QTH-01**: Organiser can open and share a pot (US-15)
- [x] **QTH-02**: Anyone with the link can contribute with a wish (US-16)
- [x] **QTH-03**: Organiser can send it or refund everyone (US-17)

### Business

- [x] **BIZ-01**: Maker imports a CSV with row-level errors (US-18)
- [x] **BIZ-02**: A different person approves; balance is enforced (US-19)
- [x] **BIZ-03**: Receipt for face value, no fees (US-20)
- [x] **BIZ-04**: Batch report; returns credit the company (US-21)

### Shops and Operations

- [x] **MER-01**: Cashier checks and redeems, in part or full (US-22)
- [x] **MER-02**: Shop sees what it is owed (US-23)
- [x] **OPS-02**: Expired balances are recorded as income, once (US-26)
- [x] **OPS-01**: Operations sees ledger proof, stuck gifts, settlement and audit log (US-24, US-25)

## v2 Requirements

- **PAY-01**: Live payment provider with webhooks and refunds
- **MSG-01**: Live WhatsApp templates and SMS sender ID
- **REG-01**: Issuing structure approved; ZATCA clearance; PDPL programme
- **EXP-01**: Honour a request for an expired balance (SAMA 2.15.6)
- **RSK-01**: Velocity limits and fraud screening
- **API-01**: Business API and HR system connectors
- **CRD-01**: Refund or reclaim of a claimed card's balance

## Out of Scope

| Feature | Reason |
|---------|--------|
| Cash-out, resale | Regulatory |
| Native apps | Adds a step for recipients |
| Loyalty points | Not the core loop |

## Traceability

| Requirement | Phase | Status |
|-------------|-------|--------|
| FND-01 | Phase 1 | Complete |
| FND-02 | Phase 1 | Complete |
| FND-03 | Phase 1 | Complete |
| SEND-01 | Phase 2 | Complete |
| SEND-02 | Phase 2 | Complete |
| SEND-03 | Phase 2 | Complete |
| SEND-04 | Phase 2 | Complete |
| SEND-05 | Phase 2 | Complete |
| TRK-01 | Phase 3 | Complete |
| TRK-02 | Phase 3 | Complete |
| TRK-03 | Phase 3 | Complete |
| TRK-04 | Phase 3 | Complete |
| TRK-05 | Phase 3 | Complete |
| RCV-01 | Phase 3 | Complete |
| RCV-02 | Phase 3 | Complete |
| RCV-03 | Phase 3 | Complete |
| RCV-04 | Phase 3 | Complete |
| QTH-01 | Phase 4 | Complete |
| QTH-02 | Phase 4 | Complete |
| QTH-03 | Phase 4 | Complete |
| BIZ-01 | Phase 5 | Complete |
| BIZ-02 | Phase 5 | Complete |
| BIZ-03 | Phase 5 | Complete |
| BIZ-04 | Phase 5 | Complete |
| MER-01 | Phase 6 | Complete |
| MER-02 | Phase 6 | Complete |
| OPS-01 | Phase 6 | Complete |
| OPS-02 | Phase 6 | Complete |

**Coverage:** v1 requirements: 28 total, 28 mapped, 0 unmapped

---
*Last updated: 2026-12-25 after v1 verification. "Complete" means verified by tests against sandbox providers, not with real users or money.*
