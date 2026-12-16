import { html } from 'lit';
import type { IconName } from '../../icon.js';
import type { Status, StatusUiModel } from '../models/statusUiModel.js';
import { statusPrimitive } from '../primitives/statusPrimitive.js';
import '../../icon.js';

const ICONS: Record<Status, IconName> = { pending: 'clock', unconfirmed: 'clock', succeeded: 'check', failed: 'close', expired: 'clock' };

/** Colour plus icon plus word, so it never depends on colour alone. */
export const statusBadge = ({ status, text }: StatusUiModel) => statusPrimitive({ icon: html`<pas-icon name=${ICONS[status]}></pas-icon>`, text });
