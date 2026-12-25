# Requirements: Avalan

**Defined:** 2026-12-25
**Core Value:** A paid gift is either claimed or returned. Never lost.

## v1 Requirements

### Foundation

- [ ] **FND-01**: Every money movement is a balanced double entry in integer halalas (US-24)
- [ ] **FND-02**: Arabic RTL default and full English, switchable on every page
- [ ] **FND-03**: Payment and messaging sit behind sandbox adapters

### Send

- [ ] **SEND-01**: Sender can order a gift by occasion, amount, person and message (US-01)
- [ ] **SEND-02**: Sender can leave the shop open or choose one (US-02)
- [ ] **SEND-03**: Sender can schedule in Riyadh time (US-03)
- [ ] **SEND-04**: Sender can include up to 20 recipients in one payment (US-04)
- [ ] **SEND-05**: Guest payment is idempotent and recoverable (US-05)

### Track

- [ ] **TRK-01**: Sender sees the status of each gift (US-06)
- [ ] **TRK-02**: Sender can change number, reschedule, resend (US-07)
- [ ] **TRK-03**: Sender can cancel for a full refund until claimed (US-08)
- [ ] **TRK-04**: Unclaimed gifts trigger reminders, then return at day 90 (US-09)
- [ ] **TRK-05**: Sender can sign in by phone to see past gifts (US-10)

### Receive

- [ ] **RCV-01**: Recipient sees the sender first and verifies with last 4 digits (US-11)
- [ ] **RCV-02**: Recipient splits across 1 to 3 shops (US-12)
- [ ] **RCV-03**: Recipient can return to codes, QR and balance (US-13)
- [ ] **RCV-04**: Recipient can thank the sender (US-14)

### Qattah

- [ ] **QTH-01**: Organiser can open and share a pot (US-15)
- [ ] **QTH-02**: Anyone with the link can contribute with a wish (US-16)
- [ ] **QTH-03**: Organiser can send it or refund everyone (US-17)

### Business

- [ ] **BIZ-01**: Maker imports a CSV with row-level errors (US-18)
- [ ] **BIZ-02**: A different person approves; balance is enforced (US-19)
- [ ] **BIZ-03**: Tax invoice with ZATCA QR payload (US-20)
- [ ] **BIZ-04**: Batch report; returns credit the company (US-21)

### Shops and Operations

- [ ] **MER-01**: Cashier checks and redeems, in part or full (US-22)
- [ ] **MER-02**: Shop sees what it is owed (US-23)
- [ ] **OPS-01**: Operations sees ledger proof, stuck gifts, settlement and audit log (US-24, US-25)

## v2 Requirements

- **PAY-01**: Live payment provider with webhooks and refunds
- **MSG-01**: Live WhatsApp templates and SMS sender ID
- **REG-01**: Issuing structure approved; ZATCA clearance; PDPL programme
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
| FND-01 | Phase 1 | Pending |
| FND-02 | Phase 1 | Pending |
| FND-03 | Phase 1 | Pending |
| SEND-01 | Phase 2 | Pending |
| SEND-02 | Phase 2 | Pending |
| SEND-03 | Phase 2 | Pending |
| SEND-04 | Phase 2 | Pending |
| SEND-05 | Phase 2 | Pending |
| TRK-01 | Phase 3 | Pending |
| TRK-02 | Phase 3 | Pending |
| TRK-03 | Phase 3 | Pending |
| TRK-04 | Phase 3 | Pending |
| TRK-05 | Phase 3 | Pending |
| RCV-01 | Phase 3 | Pending |
| RCV-02 | Phase 3 | Pending |
| RCV-03 | Phase 3 | Pending |
| RCV-04 | Phase 3 | Pending |
| QTH-01 | Phase 4 | Pending |
| QTH-02 | Phase 4 | Pending |
| QTH-03 | Phase 4 | Pending |
| BIZ-01 | Phase 5 | Pending |
| BIZ-02 | Phase 5 | Pending |
| BIZ-03 | Phase 5 | Pending |
| BIZ-04 | Phase 5 | Pending |
| MER-01 | Phase 6 | Pending |
| MER-02 | Phase 6 | Pending |
| OPS-01 | Phase 6 | Pending |

**Coverage:** v1 requirements: 27 total, 27 mapped, 0 unmapped

---
*Last updated: 2026-12-25 after initial definition*
