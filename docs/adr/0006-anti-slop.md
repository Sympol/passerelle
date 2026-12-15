# 0006. A binding anti-slop list

**Context.** Generated and templated interfaces converge to the same look and the same phrasing. For a payment product, looking anonymous costs trust.

**Decision.** [docs/design/anti-slop.md](../design/anti-slop.md) lists banned patterns in visuals, interface structure, copy and code, with sources and the alternative we use. Reviews apply it like a lint rule.

**Consequences.** Some popular patterns (gradient heroes, feature card grids, emoji tables, "seamless") are refused in pull requests. Exceptions are written next to the rule.
