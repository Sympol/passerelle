/**
 * Registers a custom element unless the tag is already taken. Every component calls it
 * from its own module, so importing one component is enough to use it, and loading the
 * library twice (two bundles on one page) never throws.
 */
export function defineOnce(tag: string, ctor: CustomElementConstructor, registry: CustomElementRegistry | undefined = globalThis.customElements) {
  if (registry && !registry.get(tag)) registry.define(tag, ctor);
}
