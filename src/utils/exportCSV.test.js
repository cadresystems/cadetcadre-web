import { describe, it, expect } from 'vitest';
import { csvCell } from './exportCSV';

describe('csvCell', () => {
  it('turns formulas into plain text', () => {
    expect(csvCell('=HYPERLINK("http://evil.test","Click")')).toBe('"\'=HYPERLINK(""http://evil.test"",""Click"")"');
    expect(csvCell('+1+cmd')).toBe("'+1+cmd");
    expect(csvCell('@SUM(A1)')).toBe("'@SUM(A1)");
  });
  it('leaves names, numbers and blanks alone', () => {
    expect(csvCell(-3.5)).toBe('-3.5');
    expect(csvCell('+15')).toBe('+15');
    expect(csvCell(null)).toBe('');
    expect(csvCell('Smith, Pat')).toBe('"Smith, Pat"');
  });
});
