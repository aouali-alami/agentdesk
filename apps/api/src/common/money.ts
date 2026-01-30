/** Amounts are stored as integer cents to avoid floating point drift. */
export const toAmount = (cents: number): number => Math.round(cents) / 100;

export const formatMoney = (cents: number, currency = 'EUR'): string =>
  new Intl.NumberFormat('en-IE', { style: 'currency', currency }).format(toAmount(cents));
