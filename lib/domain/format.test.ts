import { describe, expect, it } from 'vitest';

import { formatFrenchDateTime } from './format';

describe('formatFrenchDateTime', () => {
  it('formats a timestamp deterministically in the Paris timezone', () => {
    expect(formatFrenchDateTime('2026-08-02T07:12:51.000Z')).toBe('02 août 2026 à 09:12');
  });
});
