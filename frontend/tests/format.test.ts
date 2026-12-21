import { describe, expect, it } from 'vitest';
import { formatDzd, formatAlgiersDate } from '@/lib/format';

describe('formatDzd', () => {
  it('formats whole amounts in FR and AR without float arithmetic', () => {
    expect(formatDzd('1250', 'fr')).toBe('1 250 DA');
    expect(formatDzd('1250.00', 'fr')).toBe('1 250 DA');
    expect(formatDzd('1250', 'ar')).toBe('1 250 د.ج');
    expect(formatDzd('148600000.00', 'ar')).toBe('148 600 000 د.ج');
  });

  it('keeps fractional dinars with two decimals', () => {
    expect(formatDzd('72.50', 'fr')).toBe('72,50 DA');
    expect(formatDzd('108.05', 'ar')).toBe('108,05 د.ج');
  });
});

describe('formatAlgiersDate', () => {
  it('formats UTC timestamps in Africa/Algiers timezone (UTC+1)', () => {
    const out = formatAlgiersDate('2026-12-20T10:15:00Z', 'fr');
    expect(out).toContain('11:15');
    expect(out).toContain('2026');
  });
});
