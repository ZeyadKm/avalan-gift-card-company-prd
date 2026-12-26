---
phase: 07-finish
plan: 01
subsystem: finish
requirements-completed: []
key-files:
  created:
    - e2e/run.mjs
    - DESIGN.md
    - tests/hardening.test.ts
    - src/note.tsx
    - src/styles.css
  modified: []
key-decisions: []
completed: 2026-12-25
status: complete
---

# Phase 7: Finish Summary

**Browser loop, accessibility scan, an independent design review and an independent money and security review.**

## Accomplishments
- The whole loop passes in a real browser, phone and desktop, both languages
- Impeccable's detector and review findings are fixed or listed

## Deviations
- **Design review.** Eight material findings: page ground, note missing from tracking, figure legibility, headline spacing, engraving depth, copy, stale error, qattah layout. All acted on. A serial number was declined because a recipient could mistake it for the code.
- **Money and security review.** Fourteen findings, two critical: one payment could fund two things, and money could be taken with nothing recorded. All fixed, each with a test in tests/hardening.test.ts.
- **Accepted detector finding.** "AI colour palette" on violet headings: violet is the ink of the SAR 500 note.

## Not done
- No load test, no test with real users, no live provider.
