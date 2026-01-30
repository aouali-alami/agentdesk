import { titleFrom } from './conversations.service';

describe('titleFrom', () => {
  it('uses the first message as the title', () => {
    expect(titleFrom('Which orders are unpaid?')).toBe('Which orders are unpaid?');
  });

  it('collapses whitespace and truncates long messages', () => {
    const title = titleFrom(`Please   look into\n${'a very long question '.repeat(10)}`);
    expect(title.length).toBeLessThanOrEqual(60);
    expect(title.startsWith('Please look into a very long')).toBe(true);
    expect(title.endsWith('…')).toBe(true);
  });

  it('falls back to a default for blank input', () => {
    expect(titleFrom('   ')).toBe('New conversation');
  });
});
