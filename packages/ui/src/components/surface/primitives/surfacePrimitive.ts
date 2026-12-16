import { css } from 'lit';
import { html, unsafeStatic } from 'lit/static-html.js';
import { SURFACE_TAGS, type SurfaceTag } from '../models/surfaceUiModel.js';

export const surfaceLayout = css`
  :host { display: block; }
  .s { height: 100%; }
`;

export const surfacePrimitive = ({ tag }: { tag: SurfaceTag }) => {
  // The tag is written into the template as is: only the known ones, whatever the attribute says.
  const t = unsafeStatic(SURFACE_TAGS.includes(tag) ? tag : 'div');
  return html`<${t} class="s" part="surface"><slot></slot></${t}>`;
};
