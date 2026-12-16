import { LitElement } from 'lit';
import { defineOnce } from '../../internal/define.js';
import { base } from '../../internal/styles.js';
import type { SurfacePadding, SurfaceRadius, SurfaceTag, SurfaceUiModel, SurfaceVariant } from './models/surfaceUiModel.js';
import { surfaceLayout } from './primitives/surfacePrimitive.js';
import { surfaceStyles } from './variants/surface.styles.js';
import { surfaceBlock } from './variants/surfaceVariants.js';

/**
 * Polymorphic container. One component for every block of the interface: its `variant`
 * says how it sits on the page, `as` says what it is, `padding` follows the Fibonacci space scale.
 * `glass` is meant for things that sit over moving content (bars, sheets), not static cards.
 */
export class PasSurface extends LitElement {
  static override properties = {
    variant: { reflect: true },
    as: {},
    padding: { reflect: true },
    radius: { reflect: true },
  };
  static override styles = [base, surfaceLayout, surfaceStyles];
  declare variant: SurfaceVariant;
  declare as: SurfaceTag;
  declare padding: SurfacePadding;
  declare radius: SurfaceRadius;

  constructor() {
    super();
    this.variant = 'plain';
    this.as = 'div';
    this.padding = '6';
    this.radius = 'card';
  }

  private get model(): SurfaceUiModel {
    return { kind: 'block', tag: this.as };
  }

  override render() {
    return surfaceBlock(this.model);
  }
}

defineOnce('pas-surface', PasSurface);
