export type PrivateAssetType = 'real_estate' | 'company' | 'private_equity';

export interface PrivateAsset {
  id: number;
  name: string;
  assetType: PrivateAssetType;
  currency: string;
  ownerNote?: string;
  createdAt: string;
}

export interface PrivateAssetOwner {
  assetId: number;
  personId: number;
  ownershipPct: number;
}

export interface PrivateAssetValuation {
  id: number;
  assetId: number;
  valuationDate: string;
  valueCents: number;
  source: string;
  note?: string;
  createdAt: string;
}

/**
 * Validates ownership percentages for a private asset.
 * - Each percentage must be between 0 and 100 (inclusive).
 * - The sum of all ownership percentages must not exceed 100.
 *
 * @param owners Array of owner ownership percentages
 * @returns boolean true if valid, throws Error if invalid
 */
export function validateOwnerships(
  owners: Array<{ personId: number; ownershipPct: number }>
): boolean {
  let sum = 0;
  for (const owner of owners) {
    if (owner.ownershipPct < 0 || owner.ownershipPct > 100) {
      throw new Error(
        `Ownership percentage must be between 0 and 100. Found: ${owner.ownershipPct}%`
      );
    }
    sum += owner.ownershipPct;
  }

  // To prevent floating point inaccuracies, we check within a small epsilon
  if (sum > 100.0001) {
    throw new Error(`Total ownership percentage cannot exceed 100%. Found: ${sum}%`);
  }

  return true;
}

/**
 * Calculates the quote-part (net value for the active scope) of a private asset valuation.
 *
 * @param latestValuationCents Latest asset valuation in cents
 * @param ownershipPct Active scope ownership percentage (0-100)
 */
export function calculateQuotePart(latestValuationCents: number, ownershipPct: number): number {
  return Math.round((latestValuationCents * ownershipPct) / 100);
}
