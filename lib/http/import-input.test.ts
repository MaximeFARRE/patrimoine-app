import { describe, expect, it } from 'vitest';

import { parseOptionalPersonId } from './import-input';

describe('parseOptionalPersonId', () => {
  it('accepts positive integer identifiers only', () => {
    expect(parseOptionalPersonId('12')).toBe(12);
    expect(parseOptionalPersonId(null)).toBeNull();
    expect(parseOptionalPersonId('0')).toBeNull();
    expect(parseOptionalPersonId('1.5')).toBeNull();
    expect(parseOptionalPersonId('invalid')).toBeNull();
  });
});
