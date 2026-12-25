---
name: Avalan
description: Every gift is a freshly engraved note made out to one person
colors:
  yellow-field: "#ffce00"
  yellow-ink: "#c04400"
  yellow-deep: "#2d2c2b"
  yellow-paper: "#fff3c4"
  green-field: "#02873e"
  green-ink: "#02733a"
  green-deep: "#06401f"
  green-paper: "#def5e4"
  blue-field: "#0061ef"
  blue-ink: "#0058d8"
  blue-deep: "#0a2a6b"
  blue-paper: "#e1eeff"
  purple-field: "#3b197f"
  purple-ink: "#5431a5"
  purple-deep: "#2b1160"
  purple-paper: "#eee6fd"
  pink-field: "#ffa1cc"
  pink-ink: "#b01c66"
  pink-deep: "#560b31"
  pink-paper: "#ffe6f1"
  charcoal: "#2d2c2b"
  text-soft: "#605c59"
  cream: "#f9f4f2"
  stop: "#c1121f"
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
    backgroundColor: "{colors.charcoal}"
    textColor: "#ffffff"
    rounded: "{rounded.control}"
    padding: "8px 22px"
    height: "48px"
  button-go:
    backgroundColor: "{colors.yellow-field}"
    textColor: "{colors.charcoal}"
    rounded: "{rounded.control}"
    height: "56px"
  field:
    backgroundColor: "#ffffff"
    textColor: "{colors.charcoal}"
    rounded: "{rounded.control}"
    padding: "9px 13px"
    height: "48px"
---

# Design System: Avalan

## Overview
**Creative North Star: "The Crisp Note"**

Before Eid, people queue at the bank for new notes because an old one is not a gift. Avalan is that crisp note, made out to one person. Its material is intaglio line work: rosettes and wave bands calculated from the recipient's name, so nobody else's note looks the same.

The person's name is always the largest thing on the note. Shops appear as words, never as a wall of logos. Colour comes from the amount, as it does on real money, and the page takes its one bright field from it.

The owner asked for the palette to learn from Headspace: flat, saturated fields on white and warm cream, with charcoal text. The colours were measured on headspace.com on 25 December 2026. Only the colour is borrowed. The engraving, lettering, layout and note are Avalan's own, and no Headspace characters, curves or illustration style are used.

**Key Characteristics:**
- One full field of ink, one note nearly as wide as the page
- Line work that is computed, never imitated texture
- Arabic leads; English is set with equal care
- One bright field at a time, on white

## Colors
Five flat, cheerful fields on white, held together by charcoal.

### Primary
Each amount has a **field** (the bright area), an **ink** (line work and links on white) and a **paper** (the note).

- **Yellow** (#ffce00, ink #c04400): the default, SAR 100 to 249, and the sealed gift.
- **Green** (#02873e, ink #02733a): under SAR 100. Also marks success at the till and in operations.
- **Blue** (#0061ef, ink #0058d8): SAR 250 to 499.
- **Purple** (#3b197f, ink #5431a5): SAR 500 to 999, and company pages.
- **Pink** (#ffa1cc, ink #b01c66): SAR 1,000 and above, and qattah on the home page.

### Neutral
- **Charcoal** (#2d2c2b): text, and buttons on yellow and pink pages. **Soft text** (#605c59).
- **White**: the page. **Cream** (#f9f4f2): footer and the shops section.
- **Stop** (#c1121f): errors, failed delivery and taking money back.

### Named Rules
**The Denomination Rule.** The amount chooses the colour. Set `data-ink`; never pick one by hand.

**The One Field Rule.** A screen shows one bright field at a time, flat, next to white. Colour is not washed over the whole page.

**The Dark on Light Rule.** Yellow and pink always carry charcoal text and a charcoal button. Green, blue and purple carry white text and a yellow button.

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
On white: charcoal on yellow and pink pages, the ink elsewhere. On a bright field: charcoal or yellow, whichever stands out. Quiet outlined buttons for the rest. At least 44px tall. Hover deepens the fill. Focus is a 3px ring, 3px clear.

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
- **Don't** put white text on yellow or pink.
- **Don't** borrow Headspace's characters, curved edges or illustration.
