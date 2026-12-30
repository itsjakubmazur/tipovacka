---
name: OKTAGON GARÁŽ Tipovačka
description: Tipovačka na Oktagon MMA galavečery pro uzavřenou partu kamarádů
colors:
  background: "#e3e4e6"
  background-dark: "#121212"
  surface: "#ffffff"
  surface-dark: "#1e1e1e"
  raised: "#eeeff1"
  raised-dark: "#2c2c2c"
  accent: "#ffd400"
  rival-blue: "#2563eb"
  success: "#15803d"
  danger: "#dc2626"
typography:
  display:
    fontFamily: "var(--font-wrapped), Geist, sans-serif"
    fontWeight: 400
    textTransform: "uppercase"
  body:
    fontFamily: "Geist, Arial, Helvetica, sans-serif"
rounded:
  corner: "var(--corner), corner-shape: bevel"
---

# Design System: OKTAGON GARÁŽ Tipovačka

## The idea

**Karta je plakát a tvůj tip ho obarví.** Every fight is a fight poster: two
men on a slant, surnames as large as the space lets them be. An untipped card
is grey. Picking a winner floods his half with yellow paint. A finished card is
a wall of posters only its owner could have made.

Everything else stays quiet so the paint can be loud.

## Paint

Yellow `#ffd400` is solid paint, never a tint, glow or gradient. It means one
of three things: what you picked, who you are, the one thing to press.

- Picked corner: `.corner-accent`, arriving with `.corner-flood`.
- Pick that missed: `.corner-missed`, the same paint worn off.
- Your row on a board: `.row-me`, yellow with black text.
- Text on yellow is black, in both themes.
- Rival blue `#2563eb` exists only where two tippers are compared.
- Green and red mean graded right and wrong, nothing else.

## Materials

Flat and opaque. Depth is a step of lightness: `background` → `surface` →
`raised`, with `line` hairlines between rows. No blur, no glow, no gradients.
Only what truly floats (`.mat-panel`, `.mat-floating`) casts a shadow.

`.mat-surface` card · `.mat-pill` chip · `.mat-field` input · `.mat-accent`
primary action · `.mat-panel` sheet · `.mat-chrome` header and bottom bar,
black in both themes.

## Corners

Cut, like the cage. `corner-shape: bevel` with `--corner`; browsers without it
get a small 4px radius. Large pieces (fight cards, the winner, duels) use
`.cut`, which works everywhere. It clips its content, so anything that must
escape a card (sheets, dialogs) goes through a portal into `<body>`, and focus
rings inside it are drawn inset.

## Type

- `.display-type` (Anton, uppercase): surnames, page titles, section titles,
  ranks and points. Never below 20px, never for sentences. Line height at least
  1.28 where a name can carry Czech accents over a clipped edge.
- Geist: everything you read. Sentence case, minimum 12px, usually 14px.
- No small line above headings, no wide-tracked capitals. Facts go under a title.

## Boards

A ranking is one sheet of rows, not a stack of cards. The bar behind a row is
its points against the leader's. The winner gets a full yellow poster with the
belt; second and third sit below it.

## The belt and duels

The belt is the only object drawn with real gold and shading, so it reads as a
thing you can hold. Do not reuse that treatment. Duels and comparisons use
`VersusPoster`: two tippers billed the way fighters are.

## Fight card, front and back

Front: label, faces, surnames, record, odds, method, round. Behind "O zápase":
tale of the tape, form, earlier meetings, write-up, profiles. A finished fight
is one row (winner's face, method, your points) that opens to the full card.

## Motion

Hand-written CSS, short, and always caused by something: paint flooding a
corner, a result wiping in, tips turning over at the lock, the belt changing
hands. Every animation has a `prefers-reduced-motion` fallback. Nothing loops
except what is live right now.

## Floor

Contrast 4.5:1, tap targets around 44px, both themes, no sideways scroll at
360px, informal Czech. State is never carried by colour alone.

## Kecárna

One shared thread, on `/kecarna`, docked next to a gala on desktop and in a sheet over it on phones. Your messages are `row-me` yellow, everyone else's sit on `--raised` (white on the light page), both `.cut` at 8px. What the app says itself is a full-width inverted strip (black on light, white on dark) that links to what it talks about. A message is its own menu: tap it to react, reply or delete. A mention of you is highlighted in yellow.
