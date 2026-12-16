import { css } from 'lit';
import { html, unsafeStatic } from 'lit/static-html.js';
import { TEXT_TAGS, type TextTag } from '../models/textUiModel.js';

export const textLayout = css`
  :host { display: block; }
  .t { margin: 0; font: inherit; }
`;

export const textPrimitive = ({ tag, classes }: { tag: TextTag; classes: string }) => {
  // The tag is written into the template as is: only the known ones, whatever the attribute says.
  const t = unsafeStatic(TEXT_TAGS.includes(tag) ? tag : 'span');
  return html`<${t} class="t ${classes}" part="text"><slot></slot></${t}>`;
};
