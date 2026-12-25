---
name: Avalan
description: Every gift is a freshly engraved note made out to one person
colors:
  madder-ink: "#a8174f"
  madder-deep: "#5a0a2b"
  madder-paper: "#fbe9ef"
  teal-ink: "#0a6a60"
  teal-deep: "#04413b"
  teal-paper: "#e1f3ee"
  cobalt-ink: "#1c4bb0"
  cobalt-deep: "#0e2a69"
  cobalt-paper: "#e5ecfc"
  violet-ink: "#5b2f9d"
  violet-deep: "#321662"
  violet-paper: "#eee7fa"
  umber-ink: "#8b420c"
  umber-deep: "#4c2404"
  umber-paper: "#f9e8dc"
  saffron: "#f5b82e"
  saffron-text: "#2a1a00"
  text: "#191b2a"
  text-soft: "#4d5268"
  stop: "#ad1f1f"
typography:
  display:
    fontFamily: "Avalan Display, serif"
    fontSize: "clamp(2rem, 5vw, 3.1rem)"
    fontWeight: 400
    lineHeight: 1.25
  headline:
    fontFamily: "Avalan Display, serif"
    fontSize: "clamp(1.5rem, 3vw, 2rem)"
    fontWeight: 400
    lineHeight: 1.25
  body:
    fontFamily: "Readex Pro Variable, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.75
  label:
    fontFamily: "Readex Pro Variable, sans-serif"
    fontSize: "0.95rem"
    fontWeight: 500
rounded:
  note: "6px"
  control: "10px"
spacing:
  control-gap: "10px"
  field-gap: "16px"
  page-bottom: "88px"
components:
  button-primary:
    backgroundColor: "{colors.madder-ink}"
    textColor: "#ffffff"
    rounded: "{rounded.control}"
    padding: "8px 22px"
    height: "48px"
  button-primary-hover:
    backgroundColor: "{colors.madder-deep}"
  button-go:
    backgroundColor: "{colors.saffron}"
    textColor: "{colors.saffron-text}"
    rounded: "{rounded.control}"
    height: "56px"
  field:
    backgroundColor: "#ffffff"
    textColor: "{colors.text}"
    rounded: "{rounded.control}"
    padding: "9px 13px"
    height: "48px"
---

# Design System: Avalan

## Overview
**Creative North Star: "The Crisp Note"**

Before Eid, people queue at the bank for new notes because an old one is not a gift. Avalan is that crisp note, made out to one person. Its material is intaglio line work: rosettes and wave bands calculated from the recipient's name, so nobody else's note looks the same.

The person's name is always the largest thing on the note. Shops appear as words, never as a wall of logos. Colour comes from the amount, as it does on real money, and everything on the page takes its tint from it.

This language was chosen by the builder while the owner was away. It has not yet been confirmed by the owner.

**Key Characteristics:**
- One full field of ink, one note nearly as wide as the page
- Line work that is computed, never imitated texture
- Arabic leads; English is set with equal care
- Saffron is reserved for the next step

## Colors
Five banknote inks, each with a deep shade for text and a pale paper, plus saffron.

### Primary
- **Madder** (#a8174f): the default ink, SAR 100 to 249.
- **Teal** (#0a6a60): under SAR 100. Also marks success at the till and in operations.
- **Cobalt** (#1c4bb0): SAR 250 to 499.
- **Violet** (#5b2f9d): SAR 500 to 999, and company pages.
- **Umber** (#8b420c): SAR 1,000 and above.

### Secondary
- **Saffron** (#f5b82e): the main action on an ink field, and the selected denomination.

### Neutral
- **Text** (#191b2a) and **Soft text** (#4d5268).
- **Stop** (#ad1f1f): errors, failed delivery and taking money back.

### Named Rules
**The Denomination Rule.** The amount chooses the ink. Set `data-ink`; never pick a tint by hand.

**The Same Paper Rule.** The page is a paler sheet of the note's own paper: 42% paper mixed into white. No neutral grey or cream page.

## Typography
**Display Font:** Avalan Display, which is Aref Ruqaa Bold for Arabic and Rakkas for Latin and figures. **Body Font:** Readex Pro, one family for both scripts.

### Hierarchy
- **Display** (400, clamp(2rem, 5vw, 3.1rem), 1.25; 1.5 for Arabic): page titles.
- **Headline** (400, clamp(1.5rem, 3vw, 2rem), 1.25): sections, shop names, money.
- **Body** (400, 1rem, 1.75 in Arabic and 1.6 in English): at most 68 characters a line.
- **Label** (500, 0.95rem): fields.

### Named Rules
**The Wide Word Rule.** Aref Ruqaa opens gaps inside words, so Arabic display text has 0.2em extra between words, wherever it appears.

**The Latin Figures Rule.** Figures are always 0 to 9, in both languages, so codes and amounts match what a till shows.

## Layout
Pages are 1000px wide, forms 1160px in two halves, till and recipient pages narrower. Side margins run from 16px to 56px. Layout uses logical properties, so Arabic and English mirror. Two columns become one at 820px; the header, note and code cards change at 560px. Payment and split totals stay pinned to the foot of the screen.

## Elevation & Depth
Flat, with one exception: the note lifts off the page.

### Shadow Vocabulary
- **Note** (`0 18px 40px -18px` deep at 60%, `0 2px 5px` deep at 18%): the note only.

## Shapes
Notes have a 6px corner, controls 10px. Line work is stroked at a constant screen width and gets lighter from rim to heart (1.25, 0.85, 0.55).

## Components
### The note
The signature. A wave field, an engraved band top and bottom, the recipient's rosette holding the amount, corner figures, and the name in microprint. When the amount must stay private, the seal reads "Gift". It carries no serial number, because a recipient could mistake one for the code.

### Custody line
Four stops on one interleaved line: sent, delivered, opened, shop chosen. Ink fills it as the gift travels. A failed delivery turns it to Stop.

### Buttons
Filled in the current ink; saffron for the one main action on an ink field; quiet outlined buttons for the rest. At least 44px tall. Hover deepens the fill. Focus is a 3px ring, 3px clear.

### Fields
White, 1.5px border, label always visible. An error thickens the border in Stop and says what to do beneath.

### Code card
Paper gradient, engraved band, the shop's rosette behind but never under the code.

## Do's and Don'ts
### Do:
- **Do** put the recipient's name on every screen about their gift.
- **Do** say what a private figure is without showing it.
- **Do** honour reduced motion: every animation and transition is off.

### Don't:
- **Don't** imitate real Saudi notes, emblems or portraits.
- **Don't** build a grid of shop logos or a floating plastic card.
- **Don't** run line work behind codes or body text.
- **Don't** use saffron for anything but the next step or the current choice.
