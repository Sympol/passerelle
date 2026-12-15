# Passerelle design

Passerelle moves people's money. The interface has one job: make it obvious, at a glance, how much, to whom, and whether it worked. Everything below serves that, and [anti-slop.md](anti-slop.md) lists what we refuse.

Live gallery: [nativia-co.github.io/passerelle/components.html](https://nativia-co.github.io/passerelle/components.html). Tokens: [packages/tokens](../../packages/tokens). Components: [packages/ui](../../packages/ui).

## Direction

Paper and ink. A warm off-white page, near-black text, and colour only where it carries meaning. The product itself (a payment sheet, a list of transactions) is the illustration: no stock art, no blobs, no invented dashboards.

## Proportion: the golden ratio

| What | Rule | Values |
| --- | --- | --- |
| Type scale | × √φ (1.272) from 15px | 12, 15, 19, 24, 31, 39, 50, 64, 81 |
| Space | Fibonacci | 2, 3, 5, 8, 13, 21, 34, 55, 89, 144 |
| Layout | φ split | 61.8 / 38.2 columns (hero, dashboard, sections) |
| Shape | three major corners, one minor (bottom left), ratio ≈ φ² | input 8/3, badge 13/3, card 21/8, sheet 34/13. Buttons mirror each other: the primary's minor corner is top left, every other button's is bottom right, so a pair reads as one shape |
| Controls | Fibonacci heights | 34, 44 (touch minimum), 55 |
| The symbol, les deux rives | quarter discs of radius 1/φ and 1/φ² on a 100 × 61.8 golden rectangle, touching at the golden point | logo, operator mark, payment status (`pas-crossing`), every shape |

## Typography

Lexend sets every word. It was designed from reading research to be easy to read, and its wide, open letters hold up on small, low-quality screens. The secondary face is Martian Mono, a niche monospace by Evil Martians with the same wide, squared geometry: it sets amounts, phone numbers, references and code, so figures line up in every list. Both are self hosted under the SIL Open Font License. Display text is semibold with -0.04em tracking, because Lexend is wide.

## Colour: one meaning each

| Token | Means | Never used for |
| --- | --- | --- |
| `brand`, `primary` (cobalt #1D4EF5) | the symbol, the main action, keyboard focus, information | status, decoration |
| `success` (green) | the money arrived | decoration, links |
| `pending` (slate) | waiting for the customer | highlights, "experimental" labels |
| `danger` (red) | it failed, or will fail | emphasis |
| operator colours | the operator's mark, nothing else | backgrounds, charts |

Status never relies on colour alone: `pas-status` always shows an icon and a word. Every text and control pair is tested against WCAG AA in both themes (`packages/tokens/test/contrast.test.mjs`).

## Glass

Glass (`--pas-color-glass` with a 21px blur) is allowed only on surfaces that sit over moving content: the top bar once the page scrolls under it, and `pas-sheet` over the dashboard. A static card on a flat page has nothing behind it to blur, so it never gets glass.

## Motion

| Duration | Use |
| --- | --- |
| 80ms `instant` | press feedback |
| 130ms `fast` | hover, focus |
| 210ms `base` | colour and state changes |
| 340ms `slow` | sheets, a status that changes under the user's eyes |
| 890ms `crossing` | one exception: the merchant's bank rising into place when a payment succeeds |

Easing: `cubic-bezier(0.22, 1, 0.36, 1)`. Nothing loops except the pending symbol, which stops as soon as the status is final. With `prefers-reduced-motion`, states change without moving.

## Components

Polymorphic where it removes duplication: `pas-button` becomes a link with `href`; `pas-text` and `pas-surface` take `variant` (how it looks) and `as` (what it is). Native where the platform already does it well: `pas-field` wraps a real input, `pas-sheet` is a real `<dialog>`.

## Words

- Customer-facing copy is French first (`lang="en"` switches `pas-checkout`). Developer surfaces are in English, like the API.
- Say what happened and what to do next: "Le paiement n'a pas abouti. Aucun argent n'a été débité."
- Never ask for a PIN on a page, and say so on every pending payment ([ADR 0005](../adr/0005-no-pin-on-the-web.md)).
- No invented numbers, no superlatives, no "seamless". The list is in [anti-slop.md](anti-slop.md).

## Visuals

`.github/assets/banner.png` and `social-preview.png` are screenshots of `apps/site/src/banner.html`, which renders the real `pas-checkout`. To change them, edit that page, run `npm run build`, serve `apps/site/dist` and capture `banner.html` at 1280 × 640.

## Fields

A field is a soft well, a 6% tint of the text colour, so it reads on any surface in both themes. No hard border. It is 55px high and shaped with the three major corners and the minor one bottom left (`--pas-shape-input`, 13/5, close to φ²). The value, a leading label (`+237`), a trailing unit (`FCFA`) and the select chevron all sit on the same 21px inset, so the field is symmetric. The chevron is ours, drawn on the golden ratio (10 × 6.18), never the browser's.

Motion: on focus a 2px cobalt ring and a halo come in, the label turns cobalt and the chevron moves down 2px. An error turns the ring and the label red, nudges the field once (3px, 377ms) and slides the message in. Nothing moves under `prefers-reduced-motion`.
