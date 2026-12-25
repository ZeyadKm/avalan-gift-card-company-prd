---
phase: 06-counterparties
verified: 2026-12-25T23:30:00Z
status: passed
score: 2/2 must-haves verified
---

# Phase 6: Counterparties Verification Report

**Phase Goal:** Shops can accept gifts and operations can prove the books
**Status:** passed, against sandbox providers

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| 1 | A partial spend leaves the right balance, and a repeat tap changes nothing | ✓ VERIFIED | tests/partners.test.ts "US-22 takes part, then the rest, and never more" |
| 2 | The ledger check compares liabilities with live records | ✓ VERIFIED | server/ledger.ts proof(); asserted after every API test; tests/hardening.test.ts "proof notices cash that no charge explains" |
