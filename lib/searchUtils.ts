export function normalizeSearchQuery(query: string): string {
  return query.trim().replace(/\s+/g, ' ').slice(0, 200);
}

export function parsePriceFilter(value: string): number | null {
  if (value.trim() === '') return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}

export function validatePriceRange(
  minPrice: number | null,
  maxPrice: number | null,
): boolean {
  if (minPrice !== null && minPrice < 0) return false;
  if (maxPrice !== null && maxPrice < 0) return false;
  if (minPrice !== null && maxPrice !== null && minPrice > maxPrice) return false;
  return true;
}

export function getRecentSearchKey(userId: string): string {
  return `recentSearches:${userId}`;
}

export function isStaleRequest(requestId: number, currentRequestId: number): boolean {
  return requestId !== currentRequestId;
}
