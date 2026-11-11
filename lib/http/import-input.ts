export const MAX_IMPORT_FILE_SIZE_BYTES = 10 * 1024 * 1024;

export function getImportFile(value: FormDataEntryValue | null, label: string): File {
  if (!(value instanceof File) || value.size === 0) {
    throw new Error(`${label} manquant.`);
  }
  if (value.size > MAX_IMPORT_FILE_SIZE_BYTES) {
    throw new Error(`${label} dépasse la taille maximale de 10 Mo.`);
  }
  return value;
}

export function parseOptionalPersonId(value: FormDataEntryValue | null): number | null {
  if (typeof value !== 'string' || !value) return null;
  const personId = Number(value);
  return Number.isInteger(personId) && personId > 0 ? personId : null;
}
