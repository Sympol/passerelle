export interface OperatorInfo {
  name: string;
  /** CSS variable holding the operator's own color. */
  color: string;
}

export const OPERATORS: Record<string, OperatorInfo> = {
  mtn_momo: { name: 'MTN MoMo', color: 'var(--pas-color-operator-mtn-momo)' },
  orange_money: { name: 'Orange Money', color: 'var(--pas-color-operator-orange-money)' },
  wave: { name: 'Wave', color: 'var(--pas-color-operator-wave)' },
  mpesa: { name: 'M-Pesa', color: 'var(--pas-color-operator-mpesa)' },
  airtel_money: { name: 'Airtel Money', color: 'var(--pas-color-operator-airtel-money)' },
  moov_money: { name: 'Moov Money', color: 'var(--pas-color-operator-moov-money)' },
};

export const operatorInfo = (id: string): OperatorInfo => OPERATORS[id] ?? { name: id, color: 'var(--pas-color-ink-400)' };
