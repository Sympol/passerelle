# 0003. Web Components with Lit

**Context.** The same payment sheet must work in merchants' sites built with anything (plain HTML, WordPress, React, Vue, Angular, Svelte), in our dashboard and in a future web SDK.

**Decision.** Custom elements with Shadow DOM, written with Lit 3 (about 6 kB). Prefix `pas-`. Styling only through `--pas-*` tokens and `::part`. Each component registers itself on import with `defineOnce`, so two bundles on one page do not collide. Native elements stay native: `pas-field` wraps a real `<input>`, `pas-sheet` is a real `<dialog>`.

**Consequences.** One implementation for every framework. ARIA references cannot cross shadow roots, so labels and descriptions that must point to a control are created in the light DOM.
