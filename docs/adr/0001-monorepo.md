# 0001. npm workspaces monorepo

**Context.** Passerelle started as one package. It now ships a server, connectors, a simulator, design tokens, Web Components, a dashboard and a website, and will add SDKs. Contributors usually touch one of these.

**Decision.** One repository, npm workspaces (no extra tool), TypeScript project references (`tsc -b`) for incremental builds. Packages are published under `@nativia/passerelle-*`; `@nativia/passerelle` is the command line.

**Consequences.** Package boundaries are enforced by the compiler: a package cannot import what it does not declare. Node 22 or newer is required. No Nx, Turborepo or Lerna until build times call for it.
