# Anti-slop rules

"Slop" is what you get when nobody makes a choice: the statistical average of every landing page, dashboard and paragraph a model has seen. It is not ugly. It is anonymous, and anonymous is worse for a product that asks people to trust it with their money.

This list is binding for everything in this repository: the interface, the website, the visuals, the README and the docs. A pull request that adds one of these patterns is changed before merge. When a rule has a legitimate exception, the exception is written next to it.

Sources, read in December 2026:
- Paralect, [Signs of AI slop in design: 21 patterns](https://www.paralect.com/blog/signs-of-ai-slop-in-design)
- 925Studios, [AI slop fonts and gradients](https://www.925studios.co/blog/ai-slop-design-tells)
- prg.sh, [Why your AI keeps building the same purple gradient website](https://prg.sh/ramblings/Why-Your-AI-Keeps-Building-the-Same-Purple-Gradient-Website)
- Wikipedia, [Signs of AI writing](https://en.wikipedia.org/wiki/Wikipedia:Signs_of_AI_writing)

## Visual design

| Banned | Why | What we do instead |
| --- | --- | --- |
| Purple or blue-to-purple gradients, gradient text | The default of every generator since 2022, it says "AI startup" before a word is read | One solid signature color per meaning. No gradient text, ever |
| Inter (or any "safest choice" font) everywhere | It is the median answer, not a decision | Lexend for every word, Martian Mono for amounts, references and code |
| Centered hero over three rounded feature cards | The Tailwind tutorial layout, memorized by every model | A first view with only the symbol, one sentence and one action, then the product itself telling the story of a payment as the page scrolls |
| Same radius and same shadow on everything | Nothing tells you what is clickable | Shapes come from the symbol: three major corners and one minor, sized by role. Most elements have no shadow |
| Borders around every block, boxes in boxes | Borders stop meaning "these belong together" | Group with space first. A border only for inputs and a selected item |
| Decorative glass cards floating over color blobs | Lowers contrast, means nothing | Glass only for things that sit **over** moving content: the top bar, the payment sheet, a drawer |
| Color blobs, glows, neon edges, background grid lines | Pointing at everything means pointing at nothing | Flat paper background. Light comes from hierarchy, not effects. One written exception: [the night](README.md#the-night) that ends the home page |
| Colored stripe on the side of cards | Wears out the signal you need for real alerts | Color edges only for statuses that ask for action |
| Eyebrow labels in caps above every heading | An extra line that says nothing | No eyebrows. Real information goes in the heading |
| Badges and dots that mean nothing ("NEW", "LIVE", "BETA") | If every feature is new, none is | A badge only when it changes what the user does. Each color has one meaning in the whole product |
| Monospace for labels, inputs and buttons | Borrowed "technical" look | Monospace for code, ids and things people copy |
| Emoji as icons | Different on every device, reads like a chat | One stroke icon set drawn on the same grid, or no icon |
| Placeholder logos, initials in circles, grey image boxes, grey squares behind icons in tables | Looks unfinished | Real product screenshots. Operator marks use the operator's own color and name |
| Floating "stat" chips, fake dashboards, invented metrics | Proof nobody can check | Show the real simulator. No invented numbers in marketing |
| Overstuffed screens (insight banner, tips, quick actions...) | Everything competes, nothing is found | Each screen answers 1 or 2 questions. Remove what nobody acts on |
| Light grey text on white | Unreadable in the sun, fails accessibility | Body text at 4.5:1 minimum, secondary text at 4.5:1 too |
| Motion with nothing to say: pulsing dots, bouncing buttons, logo marquees, the same fade-up on every block | The eye goes everywhere, the page feels busy | Motion tells the story of a payment or reveals content once, in order, as it arrives: the headline word by word, the steps one after the other, the webhook after the request, the symbol assembling. Interface state changes stay under 350 ms; reveals use 610 or 890 ms (Fibonacci). Respect `prefers-reduced-motion`. One written exception: the symbol completes itself in 890 ms when a payment succeeds, because that moment is the reason the product exists |
| Illustrations of abstract shapes labelled with words | A picture that needs a caption adds nothing | Show the real thing or write one clear sentence |

## Writing

| Banned | Instead |
| --- | --- |
| "AI vocabulary": delve, crucial, pivotal, robust, seamless, leverage, unlock, empower, elevate, harness, streamline, cutting-edge, game-changer, tapestry, landscape, testament, vibrant, showcase, underscore, foster, meticulous, intricate, boasts, realm, journey, "in today's fast-paced world" | The plain word: use, important, works, shows, has |
| Negative parallelisms: "not just X, but Y", "it's not X, it's Y" | Say what it is |
| Rule of three by reflex (three adjectives, three bullets, three cards) | As many items as there really are |
| Numbers written as words in headings and buttons | Digits: "4 operators", "10 scenarios" |
| Long noun-stack titles that read like a product category | Short titles that start with a verb and name a result |
| Promotional filler: "revolutionary", "world-class", "best-in-class", "next-generation" | A fact the reader can check |
| Vague attributions: "experts say", "many believe" | A named source with a link, or nothing |
| Emoji in headings and lists | Words |
| Em dashes used as all-purpose glue | A full stop or a comma |
| Outline-like conclusions ("Challenges and future prospects", "In conclusion") | Stop when the point is made |
| Fake social proof: round numbers, "Sarah C., CEO" | Real names and links, or no proof section |

## Code and architecture

| Banned | Instead |
| --- | --- |
| A `utils/` or `helpers/` folder that grows forever | Code lives next to the domain concept it serves |
| Comments that repeat the code | Comments that say why |
| One component per screen copy-pasted with small changes | One polymorphic component with variants |
| Hard-coded colors, sizes and durations in components | Design tokens only (`var(--pas-*)`) |
| Abstractions with a single implementation "for later" | Ports exist only where there are 2 or more adapters (connectors, stores, publishers), or where a dependency would otherwise point the wrong way (`HttpRoute` keeps the server from importing the simulator) |

## How we check

- Every visual change comes with a screenshot in the pull request.
- Reviewers read this page against the screenshot before approving.
- When in doubt, remove it.

## Product patterns that are slop in payments

| Banned | Why | Instead |
| --- | --- | --- |
| A PIN or OTP field on a web page | It is what phishing pages look like; it teaches customers to type secrets anywhere | Tell the customer what to do on their phone ([ADR 0005](../adr/0005-no-pin-on-the-web.md)) |
| A spinner with no words while waiting | The customer does not know what to do or for how long | The instruction for their operator and a countdown |
| "Something went wrong" | Useless at the one moment the customer worries about their money | Say what happened and whether money was taken |
