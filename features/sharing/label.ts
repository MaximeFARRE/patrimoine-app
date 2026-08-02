export function normalizeSharingLabel(label: string): string {
  return label
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/\b(?:ref|reference)\b.*$/u, '')
    .replace(/\d+/g, '#')
    .replace(/[^a-z#]+/g, ' ')
    .replace(/(?:#\s*)+/g, '# ')
    .trim();
}

export function calculateCounterpartyShareCents(amountCents: number, pct: number): number {
  return Math.round((amountCents * pct) / 100);
}
