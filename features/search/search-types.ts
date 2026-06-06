export type SearchResultType = 'account' | 'transaction' | 'asset' | 'category' | 'import';

export type SearchResultItem = {
  id: string;
  type: SearchResultType;
  label: string;
  description: string;
  href: string;
};

export type SearchPageData = {
  q: string;
  results: SearchResultItem[];
};

export function scopedHref(
  pathname: string,
  scopeValue: string,
  extraQuery: Record<string, string> = {}
): string {
  const params = new URLSearchParams({ scope: scopeValue, ...extraQuery });
  return `${pathname}?${params.toString()}`;
}
