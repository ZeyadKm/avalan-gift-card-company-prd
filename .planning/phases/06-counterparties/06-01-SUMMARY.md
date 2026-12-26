---
phase: 06-counterparties
plan: 01
subsystem: counterparties
requirements-completed: [MER-01, MER-02, OPS-01, OPS-02]
key-files:
  created:
    - server/shops.ts
    - server/ledger.ts
    - src/pages/staff.tsx
  modified: []
key-decisions: []
completed: 2026-12-25
status: complete
---

# Phase 6: Counterparties Summary

**Tills take part or all of a code; operations sees eight balances proved against separate records.**

## Accomplishments
- A partial spend leaves the right balance, and a repeat tap changes nothing
- The ledger check compares liabilities with live records
