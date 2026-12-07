import { describe, expect, it } from 'vitest';
import { colorHex, RAL } from '../src/colors.ts';

describe('colorHex', () => {
  it('resolves RAL codes in several spellings', () => {
    expect(colorHex('RAL9016')).toBe(RAL['9016']);
    expect(colorHex('RAL 7016')).toBe(RAL['7016']);
    expect(colorHex('8017')).toBe(RAL['8017']);
  });
  it('passes hex through and falls back for unknown codes', () => {
    expect(colorHex('#123456')).toBe('#123456');
    expect(colorHex('RAL0000', '#abcdef')).toBe('#abcdef');
    expect(colorHex(undefined, '#000000')).toBe('#000000');
  });
});
