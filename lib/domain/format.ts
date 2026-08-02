export function formatEuros(cents: number): string {
  return new Intl.NumberFormat('fr-FR', {
    style: 'currency',
    currency: 'EUR',
    maximumFractionDigits: 0,
  }).format(cents / 100);
}

export function formatSignedEuros(cents: number): string {
  const formatted = formatEuros(Math.abs(cents));
  return cents >= 0 ? `+${formatted}` : `-${formatted}`;
}

export function formatCurrency(cents: number, currency: string): string {
  return new Intl.NumberFormat('fr-FR', {
    style: 'currency',
    currency: currency.toUpperCase(),
    maximumFractionDigits: 2,
  }).format(cents / 100);
}

export function formatPercent(value: number): string {
  return new Intl.NumberFormat('fr-FR', {
    style: 'percent',
    maximumFractionDigits: 1,
  }).format(value);
}

export function formatFrenchDateTime(value: string | Date): string {
  const parts = new Intl.DateTimeFormat('fr-FR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    timeZone: 'Europe/Paris',
  }).formatToParts(typeof value === 'string' ? new Date(value) : value);
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));

  return `${values.day} ${values.month} ${values.year} à ${values.hour}:${values.minute}`;
}
