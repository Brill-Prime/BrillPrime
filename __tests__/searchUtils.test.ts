jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn().mockResolvedValue(null),
  setItem: jest.fn().mockResolvedValue(undefined),
  removeItem: jest.fn().mockResolvedValue(undefined),
}));

import {
  getRecentSearchKey,
  isStaleRequest,
  normalizeSearchQuery,
  parsePriceFilter,
  validatePriceRange,
} from '../lib/searchUtils';
import { validateCommodityForm } from '../utils/commodityUtils';
import {
  buildProductCategories,
  filterProductsByCategory,
  normalizeCategoryValue,
} from '../utils/productCategories';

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

  it('validates commodity forms and normalizes catalog categories', () => {
    expect(validateCommodityForm({
      name: 'Rice',
      description: 'Bag of rice',
      category: 'groceries',
      unit: 'kg',
      price: '20',
      availableQuantity: '5',
      minOrderQuantity: '1',
      images: [],
      specifications: {},
      tags: [],
    }).isValid).toBe(true);
    expect(normalizeCategoryValue('  Groceries  ')).toBe('groceries');
    expect(buildProductCategories([
      { category: 'Groceries' },
      { category: 'Groceries' },
      { category: 'Electronics' },
    ])).toEqual([
      { key: 'electronics', name: 'Electronics', icon: 'phone-portrait-outline', productCount: 1 },
      { key: 'groceries', name: 'Groceries', icon: 'storefront-outline', productCount: 2 },
    ]);
    expect(filterProductsByCategory(
      [{ name: 'Rice', category: 'Groceries' }, { name: 'Phone', category: 'Electronics' }],
      'groceries',
    ).map((item) => item.name)).toEqual(['Rice']);
  });
});
