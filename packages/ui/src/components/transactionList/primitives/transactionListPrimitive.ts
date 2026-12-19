import { css, html, nothing, type TemplateResult } from 'lit';

export const transactionListLayout = css`
  :host { display: block; }
  /* One grid for the whole list: every row shares the same column tracks (subgrid),
     so an amount always sits in the amount column, whatever the width of a status. */
  ol { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: minmax(0, 1fr) max-content max-content; }
  li { position: relative; display: grid; grid-column: 1 / -1; grid-template-columns: subgrid; }
  li + li::before { content: ''; position: absolute; top: 0; height: 1px; }
  button {
    all: unset; box-sizing: border-box; cursor: pointer;
    grid-column: 1 / -1; display: grid; grid-template-columns: subgrid; align-items: center;
  }
  .state { display: flex; justify-content: flex-start; }
  .who { display: flex; align-items: center; min-width: 0; }
  .who-text { display: grid; min-width: 0; }
  .ref { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .meta { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .money { display: grid; justify-items: end; }
  .empty { text-align: center; }
  @media (max-width: 610px) { ol { grid-template-columns: minmax(0, 1fr) max-content; } .state { grid-column: 1 / -1; } }
`;

export const emptyPrimitive = ({ text }: { text: string }) => html`<p class="empty">${text}</p>`;

export const listPrimitive = ({ rows }: { rows: unknown }) => html`<ol>
      ${rows}
    </ol>`;

export interface RowPrimitiveProps {
  mark: TemplateResult;
  title: string;
  detail: string;
  amount: TemplateResult;
  kindLabel: string;
  state: TemplateResult;
  current: boolean;
  onClick: () => void;
}

export const rowPrimitive = ({ mark, title, detail, amount, kindLabel, state, current, onClick }: RowPrimitiveProps) => html`<li>
          <button aria-current=${current ? 'true' : nothing} @click=${onClick}>
            <span class="who">
              ${mark}
              <span class="who-text"><span class="ref">${title}</span><span class="meta">${detail}</span></span>
            </span>
            <span class="money">
              ${amount}
              <span class="kind">${kindLabel}</span>
            </span>
            <span class="state">${state}</span>
          </button>
        </li>`;
