import { describe, expect, it } from 'vitest';
import { validateOwnerships, calculateQuotePart } from './private-assets';

describe('private-assets domain', () => {
  describe('validateOwnerships', () => {
    it('accepts a valid set of ownerships', () => {
      const valid = [
        { personId: 1, ownershipPct: 50 },
        { personId: 2, ownershipPct: 49.9 },
      ];
      expect(validateOwnerships(valid)).toBe(true);
    });

    it('accepts exact 100% total', () => {
      const valid = [
        { personId: 1, ownershipPct: 50 },
        { personId: 2, ownershipPct: 50 },
      ];
      expect(validateOwnerships(valid)).toBe(true);
    });

    it('rejects ownership values below 0%', () => {
      const invalid = [
        { personId: 1, ownershipPct: -5 },
        { personId: 2, ownershipPct: 30 },
      ];
      expect(() => validateOwnerships(invalid)).toThrow(
        'Ownership percentage must be between 0 and 100'
      );
    });

    it('rejects ownership values above 100%', () => {
      const invalid = [{ personId: 1, ownershipPct: 105 }];
      expect(() => validateOwnerships(invalid)).toThrow(
        'Ownership percentage must be between 0 and 100'
      );
    });

    it('rejects total ownership exceeding 100%', () => {
      const invalid = [
        { personId: 1, ownershipPct: 60 },
        { personId: 2, ownershipPct: 45 },
      ];
      expect(() => validateOwnerships(invalid)).toThrow(
        'Total ownership percentage cannot exceed 100%'
      );
    });
  });

  describe('calculateQuotePart', () => {
    it('calculates the correct quote-part based on ownership percentage', () => {
      expect(calculateQuotePart(20000000, 50)).toBe(10000000); // 200,000 EUR * 50% = 100,000 EUR
      expect(calculateQuotePart(15000000, 33.3333333333)).toBe(5000000); // 150,000 EUR * 33.3333% = 50,000 EUR
      expect(calculateQuotePart(10000000, 0)).toBe(0);
    });
  });
});
