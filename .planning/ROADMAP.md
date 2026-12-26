# Roadmap: Avalan

## Overview

Money correctness first, then the consumer loop from paying to spending, then the two ways of buying in bulk, then the counterparties. Design finish runs over the whole.

## Phases

- [x] **Phase 1: Foundation** - Ledger, schema, adapters, bilingual shell
- [x] **Phase 2: Send** - Home, composer, checkout
- [x] **Phase 3: Land** - Delivery, receiving, tracking, returns
- [x] **Phase 4: Qattah** - Shared pots
- [x] **Phase 5: Business** - Batches, approval, receipt
- [x] **Phase 6: Counterparties** - Till, settlement, operations
- [x] **Phase 7: Finish** - End-to-end run, accessibility, design review, shareable demo

## Phase Details

### Phase 1: Foundation
**Goal**: No money can move without balancing
**Depends on**: Nothing (first phase)
**Requirements**: [FND-01, FND-02, FND-03]
**Success Criteria** (what must be TRUE):
  1. An unbalanced entry is rejected by the code
  2. Every page switches between Arabic RTL and English LTR
**Plans**: 1 plan

Plans:
- [x] 01-01: Database, ledger, crypto, adapters, i18n

### Phase 2: Send
**Goal**: A guest can buy one or many gifts
**Depends on**: Phase 1
**Requirements**: [SEND-01, SEND-02, SEND-03, SEND-04, SEND-05]
**Success Criteria** (what must be TRUE):
  1. Name and amount typed on the home page become a paid gift
  2. Repeating a payment request does not create a second order
**Plans**: 1 plan

Plans:
- [x] 02-01: Order service, home, composer

### Phase 3: Land
**Goal**: Every gift lands, and ends claimed, returned or expired
**Depends on**: Phase 2
**Requirements**: [TRK-01, TRK-02, TRK-03, TRK-04, TRK-05, RCV-01, RCV-02, RCV-03, RCV-04]
**Success Criteria** (what must be TRUE):
  1. A recipient with no account can reach a usable code
  2. A sender can recover from a wrong number unaided
  3. A gift left alone expires on the date everyone was shown
**Plans**: 1 plan

Plans:
- [x] 03-01: Outbox worker, receive page, tracking page

### Phase 4: Qattah
**Goal**: A group can give one gift
**Depends on**: Phase 3
**Requirements**: [QTH-01, QTH-02, QTH-03]
**Success Criteria** (what must be TRUE):
  1. Three people contribute and one gift for the sum is sent
  2. Cancelling refunds each contributor in full
**Plans**: 1 plan

Plans:
- [x] 04-01: Pot service and pages

### Phase 5: Business
**Goal**: A company can reward staff under two-person control
**Depends on**: Phase 3
**Requirements**: [BIZ-01, BIZ-02, BIZ-03, BIZ-04]
**Success Criteria** (what must be TRUE):
  1. A maker cannot approve their own batch
  2. An approved batch yields a receipt whose total matches the ledger
**Plans**: 1 plan

Plans:
- [x] 05-01: Staff auth, batches, receipt

### Phase 6: Counterparties
**Goal**: Shops can accept gifts and operations can prove the books
**Depends on**: Phase 3
**Requirements**: [MER-01, MER-02, OPS-01, OPS-02]
**Success Criteria** (what must be TRUE):
  1. A partial spend leaves the right balance, and a repeat tap changes nothing
  2. The ledger check compares liabilities with live records
**Plans**: 1 plan

Plans:
- [x] 06-01: Till, settlement, operations

### Phase 7: Finish
**Goal**: Good enough to put in front of a shop or an investor
**Depends on**: Phase 6
**Requirements**: []
**Success Criteria** (what must be TRUE):
  1. The whole loop passes in a real browser, phone and desktop, both languages
  2. Impeccable's detector and review findings are fixed or listed
**Plans**: 1 plan

Plans:
- [x] 07-01: End-to-end, design review, demo build

## Progress

| Phase | Plans Complete | Status | Completed |
|-------|----------------|--------|-----------|
| 1. Foundation | 1/1 | Complete | 2026-12-25 |
| 2. Send | 1/1 | Complete | 2026-12-25 |
| 3. Land | 1/1 | Complete | 2026-12-25 |
| 4. Qattah | 1/1 | Complete | 2026-12-25 |
| 5. Business | 1/1 | Complete | 2026-12-25 |
| 6. Counterparties | 1/1 | Complete | 2026-12-25 |
| 7. Finish | 1/1 | Complete | 2026-12-25 |
