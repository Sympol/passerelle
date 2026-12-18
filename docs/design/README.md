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

The rules are measured, not trusted to the eye. `node tools/layout-check.mjs` opens the playground, the simulator (its list, a payment, the API object) and the customer page at 360, 390 and 1440px, and fails on a gap between two neighbours that is off the scale, a left edge a few pixels off the one above, a box spilling out of its container, a card that holds its content closer to one edge than the other (beyond the golden ratio), or a page that scrolls sideways. CI runs it on every pull request; a page with planted faults proves first that it still sees them.

## Typography

Lexend sets every word. It was designed from reading research to be easy to read, and its wide, open letters hold up on small, low-quality screens. The secondary face is Martian Mono, a niche monospace by Evil Martians with the same wide, squared geometry: it sets amounts, phone numbers, references and code, so figures line up in every list. Both are self hosted under the SIL Open Font License. Display text is semibold with -0.04em tracking, because Lexend is wide.

## Icons

Every icon is a Google Material Symbol, Rounded, outline (fill 0, weight 400), taken from `@material-symbols/svg-400/rounded`. Their round ends and even weight match Lexend. No icon is drawn by hand. Brand marks such as GitHub and the operators stay the brands' own. The SDKs show no icons, only the operators' logos, so the same rule holds there the day one is needed.

## Colour: one meaning each

| Token | Means | Never used for |
| --- | --- | --- |
| `brand`, `primary` (cobalt #1D4EF5) | the symbol, the main action, keyboard focus, information | status, decoration |
| `success` (green) | the money arrived | decoration, links |
| `pending` (slate) | waiting for the customer | highlights, "experimental" labels |
| `danger` (red) | it failed, or will fail | emphasis |
| operator colours | the operator's mark, nothing else | backgrounds, charts |

In the dark theme `brand` is a lighter blue (`cobalt-300`) so that lines, the logo and small shapes stay readable. The symbol at full size keeps `cobalt-500` in both themes.

On an inverse surface, text takes `text-inverse` and secondary text `text-inverse-muted`. What sits on it with a background of its own (a surface, the checkout, a sheet, a selected row) takes back `on-surface` and `on-surface-muted`. A new component that paints its own background does the same with `ownGround` from `packages/ui/src/internal/styles.ts`.

Status colours, focus and the ring of a choice have an inverse shade too (`danger-inverse`, `focus-inverse`...): the shade of the other theme. A component that draws one straight on its parent's background writes `var(--tone-danger)`, never `var(--pas-color-danger)`, and gets the right one by itself. On its own background it keeps `--pas-color-danger`. Glass is less transparent on an inverse surface (`glass-inverse`), so every colour stays readable on it.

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

Easing: `cubic-bezier(0.22, 1, 0.36, 1)`. Nothing loops except the pending symbol, which stops as soon as the status is final, and the light of [the night](#the-night), which stops when it leaves the screen. With `prefers-reduced-motion`, states change without moving.

A sheet that needs room (code beside a receipt) widens to the left in 340ms × 1.618 with the one bounce of the system, `cubic-bezier(0.34, 1.32, 0.64, 1)`: what it held keeps its width as the minor side of a golden split, and the new content fills the major side as it grows. Nothing jumps and nothing is cut. On a phone, where there is no room beside, the object grows under the receipt with the same spring and timing, and the sheet scrolls to it.

A row that opens something answers the pointer: its background fades in, the rules on both sides fade out so no line sticks out past its rounded corners, and its text steps 3px, as a choice tile lifts its icon.

Under the pointer, a button crosses. A quarter disc, the symbol's bank, grows from its minor corner and fills it, while that corner moves to the opposite side (340ms × 1.618, back in 210ms). A pair of buttons mirrors each other, so each one takes the shape of the other. The fill is `primary-hover` on the primary and a 21% tint of `brand` on the rest. A press shrinks the button to 97% in 80ms, and fills it too, so a finger gets the same answer as a pointer.

## The night

The home page is paper from top to bottom, then ends at night. It is the only place with a glow, film grain and a slow continuous movement, and it stays the only one: used twice, it becomes a background. The one other light on the page is the screen of the phone in step 3, because it is a phone.

The break between paper and night is wanted, with a hard edge and no fade. What makes it one page is what crosses that edge:

- **The payment line.** It leaves the operators, turns white as it enters the night, touches the wide bank and lights it. The bridge is drawn with the same line: 3px, round ends, 13px dots.
- **The symbol.** The banks have the size and the place they have in the SDK section, on the same golden rectangle, in the same cobalt in both themes. Past their quarter discs they run level to the edge of the screen, so they never become hills. A glow with no bank under it is a colour blob, and those stay banned.
- **The scroll.** The light goes from the wide bank down to the golden point, then up the narrow one, at the reader's pace, like the line before it. It never goes back.

Its limits:

- **Cobalt alone,** from `cobalt-900` to `cobalt-100` (`--night-0` to `--night-5`). No violet, no second hue.
- **Text in white or `cobalt-200`,** in the dark parts, at 4.5:1 or more while the light moves. The main action is white.
- **A small cost.** One WebGL shader without a library, 1 pixel per CSS pixel, 30 images a second, nothing off screen. With `prefers-reduced-motion` it is a still picture, already lit, and without WebGL a plain gradient.

The contributors cross a footbridge between the banks, because that is what passerelle means. The Website workflow puts them there after each merge (`tools/contributors.mjs`). It holds 11 places and a free one; past 11 people, the first place counts the others.

## Components

Polymorphic where it removes duplication: `pas-button` becomes a link with `href`; `pas-text` and `pas-surface` take `variant` (how it looks) and `as` (what it is). Native where the platform already does it well: `pas-field` wraps a real input, `pas-sheet` is a real `<dialog>`. Opened from the keyboard, it puts the focus where the keys act next: an element marked `autofocus` (the chosen option of a `pas-choice`), else its close button. Opened by a tap or a click, the panel itself takes the focus and no ring lights up: Safari rings whatever a script focuses, even after a tap.

### How a component is layered

On every platform a component is a folder with the same layers ([ADR 0009](../adr/0009-three-layer-ui.md)). On the web, `packages/ui/src/components/<name>/`:

| File | Holds | Never holds |
| --- | --- | --- |
| `Pas<Name>.ts` | The `<pas-x>` element: attributes, slots, events, and the model built from them. The only public part | Markup, styles |
| `models/` | The UI model: what the component shows, as a typed union of finished values | Colours, sizes, API objects |
| `variants/` | One function per kind of model, and `<name>.styles.ts`, the only file that names `--pas-*` tokens | Markup of its own |
| `primitives/` | Markup and layout from values already resolved | Tokens, custom elements |

A component that shows API data adds a mapper beside its element, a pure function from the data to the model (`checkoutMapper.ts`, `transactionListMapper.ts`), so every case is tested without a browser.

To use another component, go through its element (`<pas-amount>`) and its models, never its variants or primitives: Biome refuses the import. `packages/ui/test/layers.test.mjs` checks the rest.

`icon.ts` and `logo.ts` stay one file each. They have one look and no choice to make, so there is nothing for a variant to resolve.

The SDKs have the same four folders: `sdk/android` (`ui/components`), `sdk/ios` (`DesignSystem/Components`), `sdk/flutter` and `sdk/react-native` (`design/components`).

### A button acts, a choice waits, a badge tells

Three shapes that must never be mistaken for each other:

| Shape | Looks like | Says |
| --- | --- | --- |
| Button, `pas-button` | a filled shape, 21/8 corners | something happens when you press it |
| Choice, `pas-choice` | a 55px tile with an icon, 13/5 corners. Chosen: no fill, a 2px `brand` ring | the page shows something else |
| Badge, `pas-status` | small, an icon and a word, no pointer | nothing to press |

- **All choices stay in view.** Up to a dozen, never behind a menu. Two groups that face each other mirror their minor corner. Past a dozen, `pas-field` wraps a native select: its open list is drawn by the system (macOS, iOS, Android), not by us, so it stays for long lists only. The simulator's 14 endings are the one exception: each is a drawing beside its name, which no menu can show. On a phone they open in a sheet from below.
- **The layout never moves.** The chosen name gets a line of its own, so a long name pushes nothing.
- **It grows without a redesign.** When the names stop fitting on one line, the tiles keep only their logo and the sentence above says the name. In the SDK section this happens by itself past 5 SDKs on a side.
- **The choice and what it changes share one screen.** On a phone nothing sits between the tiles and the code of the app: the payment sheet moves up, under the words that announce it.

## The simulator

The home page shows the last 4 digits of a phone number at full size, on the 3px line every payment takes. Each stop is an ending of the simulator, and the line draws it: a detour for a retry, a dead end for a refusal, two arrivals for a webhook sent twice, dots for what nobody can see. The build fails if the simulator gets a scenario the page does not show.

On a phone held upright, everything sits on one centred axis: the stops slide under the thumb, the one in the middle is chosen, and the line runs down from it to what your server receives. A pale line behind it shows the path a payment should take. The drawings are the same, turned to run downwards; a few have a second version (`tall` in `endings.ts`) that sits on both sides of the axis.

The endings live in the design system (`packages/ui/src/endings.ts`), and `pas-ending` draws one small above its 4 digits, or, `named`, on one line with its digits and its name, so every page draws the same line. The simulator's own dashboard and the site's playground are the same workbench:
- **Golden split.** What happened takes the golden major side: the day's figure, the transactions, then the webhooks as your server got them. The test card takes the minor side. In the playground it stays in view while the page scrolls, on a screen at least 900px high; in the simulator, where the card is taller than the screen, its button stays pinned to the bottom of the screen while the card scrolls past.
- **One card for a test.** The operator (six to a row, so a dozen stay in view on two rows), the type and the amount, then the 14 endings, one to a row: the drawing, the 4 digits and a name of at most 16 characters. Two columns were tried and dropped: fourteen different shapes beside names of uneven length read as clutter. A failure draws its line in red, every other line stays in ink, and no icon follows the digits: the shape and the name tell the story.
- **A long list scrolls inside the card.** It shows as many rows as the screen leaves room for, and a half (`fitRows`, from 3½ to 7½), so the card ends on screen with what follows; the half row says there is more, and the edges fade where rows remain. On a short laptop screen (under 880px high) the card's gaps tighten from 21 to 13.
- **The choice and its effect together.** Under the list, the chosen ending says what happens and what your server receives; that event keeps the colour of its outcome, as a status badge does. The button names the number it will call, with the last 4 digits apart.
- **On a phone.** The card comes first, on one column. One line names the chosen ending, like a field, and opens the 14 in a sheet from below: the arrow keys move the choice there, a tap or Enter closes it.
- **The playground** keeps the same card, with the endpoint in place of the operator. What happens is the request, the answer and the webhooks, one under the other.

## Words

- Customer-facing copy is French first (`lang="en"` switches `pas-checkout`). Developer surfaces are in English, like the API.
- Say what happened and what to do next: "Le paiement n'a pas abouti. Aucun argent n'a été débité."
- Never ask for a PIN on a page, and say so on every pending payment ([ADR 0005](../adr/0005-no-pin-on-the-web.md)).
- No invented numbers, no superlatives, no "seamless". The list is in [anti-slop.md](anti-slop.md).

## Visuals

The README banner is a screenshot of `apps/site/src/banner.html`, which renders the real `pas-checkout`; to change it, edit that page. Every picture in the READMEs (banner, dashboard, simulated payment page, each SDK's payment sheet) is drawn from today's screens by `tools/readme-pictures.mjs`, which the Website workflow runs on each push to main and publishes under https://nativia-co.github.io/passerelle/readme/. Nobody redraws them. GitHub's own social preview is the one exception: it has no API, so after a change to the banner, upload `readme/social-preview.png` in Settings > Social preview.

## Fields

A field is a soft well, a 6% tint of the text colour, so it reads on any surface in both themes. No hard border. It is 55px high and shaped with the three major corners and the minor one bottom left (`--pas-shape-input`, 13/5, close to φ²). The value, a leading label (`+237`), a trailing unit (`FCFA`) and the select chevron all sit on the same 21px inset, so the field is symmetric. The chevron is ours, drawn on the golden ratio (10 × 6.18), never the browser's.

Motion: on focus a 2px cobalt ring and a halo come in, the label turns cobalt and the chevron moves down 2px. An error turns the ring and the label red, nudges the field once (3px, 377ms) and slides the message in. Nothing moves under `prefers-reduced-motion`.
