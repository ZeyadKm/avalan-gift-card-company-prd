import { describe, expect, it } from 'vitest';
import { bps, epochToRiyadh, normalisePhone, parseAmount, parseCsv, riyadhToEpoch } from '../shared/rules.ts';

describe('shared rules', () => {
  it('US-01 reads any common Saudi mobile format', () => {
    for (const p of ['0551234567', '551234567', '+966 55 123 4567', '00966551234567', '٠٥٥١٢٣٤٥٦٧', '966-55-123-4567']) expect(normalisePhone(p)).toBe('966551234567');
    for (const p of ['0112345678', '05512345', '+971501234567', '', 'abc']) expect(normalisePhone(p)).toBeNull();
  });
  it('reads amounts without floating point drift', () => {
    expect(parseAmount('1,250.50')).toBe(125050);
    expect(parseAmount('١٢٥٠٫٥')).toBe(125050);
    expect(parseAmount('19.99')).toBe(1999);
    for (const a of ['-5', '1.234', 'x', '']) expect(parseAmount(a)).toBeNull();
    expect(bps(1999, 1500)).toBe(300);
  });
  it('US-03 treats wall-clock time as Riyadh', () => {
    expect(riyadhToEpoch('2027-03-10T08:00')).toBe(Date.parse('2027-03-10T05:00:00Z'));
    expect(epochToRiyadh(riyadhToEpoch('2027-03-10T08:00'))).toBe('2027-03-10T08:00');
    expect(riyadhToEpoch('soon')).toBeNaN();
  });
  it('US-18 parses CSV with header, quotes, semicolons and BOM', () => {
    const rows = parseCsv('\uFEFFname,phone,amount\n"Ali, Jr",0501112222,"1,000"\n\nHuda;0501113333;50');
    expect(rows).toEqual([{ line: 2, name: 'Ali, Jr', phone: '0501112222', amount: '1,000' }, { line: 4, name: 'Huda', phone: '0501113333', amount: '50' }]);
  });
});
