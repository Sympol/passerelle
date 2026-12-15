# 0004. W3C design tokens

**Context.** Colours and sizes must be identical in CSS, in TypeScript, and later in Kotlin and Dart SDKs.

**Decision.** Tokens are JSON in the W3C Design Tokens format, in two layers: primitives (raw values) and semantic tokens per theme (`success`, `control-border`...). A 100-line script with no dependency builds CSS custom properties, an ES module, type declarations and a flat JSON file. Components use semantic tokens only.

**Consequences.** A theme is a new semantic file. Adding a platform is a new output in the same script, or Style Dictionary later if outputs multiply. Contrast is tested in `packages/tokens/test`.
