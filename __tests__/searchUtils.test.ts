import {
  getRecentSearchKey,
  isStaleRequest,
  normalizeSearchQuery,
  parsePriceFilter,
  validatePriceRange,
} from '../lib/searchUtils';

describe('search utilities', () => {
  it('normalizes extra whitespace and limits input length', () => {
    expect(normalizeSearchQuery('  rice   grains  ')).toBe('rice grains');
    expect(normalizeSearchQuery('x'.repeat(250)).length).toBe(200);
  });

  it('parses only finite non-negative price values', () => {
    expect(parsePriceFilter('')).toBeNull();
    expect(parsePriceFilter('12.50')).toBe(12.5);
    expect(parsePriceFilter('-1')).toBeNull();
    expect(parsePriceFilter('abc')).toBeNull();
  });

  it('validates combined price ranges', () => {
    expect(validatePriceRange(10, 20)).toBe(true);
    expect(validatePriceRange(20, 10)).toBe(false);
  });

  it('namespaces recent searches and detects stale responses', () => {
    expect(getRecentSearchKey('user-a')).toBe('recentSearches:user-a');
    expect(isStaleRequest(1, 2)).toBe(true);
    expect(isStaleRequest(2, 2)).toBe(false);
  });
});
