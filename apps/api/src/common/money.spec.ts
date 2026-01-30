import { formatMoney, toAmount } from './money';

describe('money', () => {
  it('converts cents to a decimal amount', () => {
    expect(toAmount(234000)).toBe(2340);
    expect(toAmount(1999)).toBe(19.99);
  });

  it('formats with the currency symbol', () => {
    expect(formatMoney(234000)).toBe('€2,340.00');
  });
});
