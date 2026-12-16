import { html } from 'lit';
import type { SheetUiModel } from '../models/sheetUiModel.js';
import { sheetPrimitive, type SheetSignals } from '../primitives/sheetPrimitive.js';
import '../../button/PasButton.js';
import '../../icon.js';

export const sheetPanel = ({ heading, closeLabel }: SheetUiModel, signals: SheetSignals & { onCloseClick: () => void }) =>
  sheetPrimitive({
    ...signals,
    heading,
    close: html`<pas-button class="close" variant="ghost" size="sm" label=${closeLabel} @click=${signals.onCloseClick}><pas-icon name="close"></pas-icon></pas-button>`,
  });
