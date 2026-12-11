import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  ScrollView,
  Dimensions,
  Modal,
  TouchableWithoutFeedback,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '../../lib/supabase';
import { useAuthStatus } from '../../features/auth/authStatus';
import {
  getRecentSearchKey,
  normalizeSearchQuery,
  parsePriceFilter,
  validatePriceRange,
} from '../../lib/searchUtils';

interface SearchResult {
  id: string;
  type: 'commodity' | 'merchant' | 'category';
  name: string;
  subtitle?: string;
  rating?: number;
  price?: number;
}

export default function SearchScreen() {
  const router = useRouter();
  const { session } = useAuthStatus();
  const userId = session?.user.id;
  const [searchQuery, setSearchQuery] = useState('');
  const [recentSearches, setRecentSearches] = useState<string[]>([]);
  const [searchResults, setSearchResults] = useState<SearchResult[]>([]);
  const [showFilters, setShowFilters] = useState(false);
  const [isSearching, setIsSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [selectedRating, setSelectedRating] = useState<number | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const searchRequest = useRef(0);

  const categories = [
    'All',
    'Groceries',
    'Electronics',
    'Fashion',
    'Food & Drinks',
    'Health & Beauty',
    'Home & Garden',
  ];

  const loadRecentSearches = useCallback(async () => {
    try {
      if (!userId) {
        setRecentSearches([]);
        return;
      }
      const searches = await AsyncStorage.getItem(getRecentSearchKey(userId));
      if (searches) {
        setRecentSearches(JSON.parse(searches));
      }
    } catch (error) {
      console.error('Error loading recent searches:', error);
    }
  }, [userId]);

  const saveSearch = async (query: string) => {
    try {
      if (!userId) return;
      const updatedSearches = [query, ...recentSearches.filter(s => s !== query)].slice(0, 10);
      setRecentSearches(updatedSearches);
      await AsyncStorage.setItem(getRecentSearchKey(userId), JSON.stringify(updatedSearches));
    } catch (error) {
      console.error('Error saving search:', error);
    }
  };

  const clearRecentSearches = async () => {
    try {
      setRecentSearches([]);
      if (userId) {
        await AsyncStorage.removeItem(getRecentSearchKey(userId));
      }
    } catch (error) {
      console.error('Error clearing searches:', error);
    }
  };

  const performSearch = async (nextPage = 0, append = false) => {
    const normalizedQuery = normalizeSearchQuery(searchQuery);
    if (normalizedQuery.length < 3) return;
    if (!supabase || !userId) {
      setSearchError('Search is unavailable');
      setSearchResults([]);
      setIsSearching(false);
      return;
    }

    const requestId = ++searchRequest.current;
    setIsSearching(true);
    setSearchError(null);
    try {
      const minPriceValue = parsePriceFilter(minPrice);
      const maxPriceValue = parsePriceFilter(maxPrice);
      if (
        (minPrice.trim() !== '' && minPriceValue === null) ||
        (maxPrice.trim() !== '' && maxPriceValue === null) ||
        !validatePriceRange(minPriceValue, maxPriceValue)
      ) {
        setSearchError('Enter a valid price range');
        setSearchResults([]);
        return;
      }

      const { data, error } = await supabase.rpc('search_catalog', {
        p_query: normalizedQuery,
        p_category: selectedCategory,
        p_min_price: minPriceValue,
        p_max_price: maxPriceValue,
        p_min_rating: selectedRating,
        p_limit: 20,
        p_offset: nextPage * 20,
      });
      if (requestId !== searchRequest.current) return;
      if (error) throw error;

      const mapped: SearchResult[] = (data ?? []).map((row: Record<string, unknown>) => ({
        id: String(row.id),
        type: row.item_type === 'merchant' ? 'merchant' : 'commodity',
        name: String(row.name),
        subtitle: typeof row.merchant_name === 'string'
          ? `From ${row.merchant_name}`
          : typeof row.merchant_address === 'string'
            ? String(row.merchant_address)
            : undefined,
        rating: typeof row.rating === 'number' ? row.rating : undefined,
        price: row.price === null ? undefined : Number(row.price),
      }));

      setSearchResults((current) => append ? [...current, ...mapped] : mapped);
      setPage(nextPage);
      setHasMore(mapped.length === 20);
      if (!append) await saveSearch(normalizedQuery);
    } catch {
      if (requestId !== searchRequest.current) return;
      setSearchResults([]);
      setSearchError('Search could not be completed');
    } finally {
      if (requestId === searchRequest.current) setIsSearching(false);
    }
  };

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- Loading a per-user cache is external state synchronization.
    void loadRecentSearches();
  }, [loadRecentSearches]);

  useEffect(() => {
    const normalizedQuery = searchQuery.trim().replace(/\s+/g, ' ');
    if (normalizedQuery.length > 2) {
      const timeout = setTimeout(() => {
        void performSearch(0, false);
      }, 300);
      return () => clearTimeout(timeout);
    }
    searchRequest.current += 1;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- Clearing stale debounced results synchronizes derived state.
    setSearchResults([]);
    setSearchError(null);
    setIsSearching(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- performSearch is the debounced catalog operation for the current UI state.
  }, [searchQuery, selectedCategory, minPrice, maxPrice, selectedRating, userId]);

  const handleSearch = (query: string) => {
    setSearchQuery(query);
    setPage(0);
    setHasMore(false);
  };

  const handleResultPress = (result: SearchResult) => {
    if (result.type === 'commodity') {
      router.push(`/commodity/${result.id}`);
    } else if (result.type === 'merchant') {
      router.push(`/merchant/${result.id}`);
    }
  };

  const getResultIcon = (type: string) => {
    switch (type) {
      case 'commodity':
        return 'cube';
      case 'merchant':
        return 'storefront';
      case 'category':
        return 'apps';
      default:
        return 'search';
    }
  };

  const handleApplyFilters = () => {
    void performSearch(0, false);
    setShowFilters(false);
  };

  const handleClearFilters = () => {
    setMinPrice('');
    setMaxPrice('');
    setSelectedRating(null);
    setSelectedCategory(null);
    setPage(0);
    void performSearch(0, false);
  };

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
          <Ionicons name="arrow-back" size={24} color="#333" />
        </TouchableOpacity>
        <View style={styles.searchContainer}>
          <Ionicons name="search" size={20} color="#666" />
          <TextInput
            style={styles.searchInput}
            placeholder="Search products, stores..."
            value={searchQuery}
            onChangeText={handleSearch}
            autoFocus
            placeholderTextColor="#999"
          />
          {searchQuery.length > 0 && (
            <TouchableOpacity onPress={() => setSearchQuery('')}>
              <Ionicons name="close-circle" size={20} color="#999" />
            </TouchableOpacity>
          )}
        </View>
        <TouchableOpacity
          onPress={() => setShowFilters(!showFilters)}
          style={styles.filterButton}
        >
          <Ionicons name="options" size={24} color="#4682B4" />
        </TouchableOpacity>
      </View>

      <ScrollView
        style={styles.content}
        showsVerticalScrollIndicator={false}
        onScroll={(event: { nativeEvent: { layoutMeasurement: { height: number }; contentOffset: { y: number }; contentSize: { height: number } } }) => {
          const { layoutMeasurement, contentOffset, contentSize } = event.nativeEvent;
          if (
            hasMore &&
            !isSearching &&
            contentOffset.y + layoutMeasurement.height >= contentSize.height - 80
          ) {
            void performSearch(page + 1, true);
          }
        }}
        scrollEventThrottle={16}
      >
        {searchQuery.length === 0 ? (
          <>
            {/* Recent Searches */}
            {recentSearches.length > 0 && (
              <View style={styles.section}>
                <View style={styles.sectionHeader}>
                  <Text style={styles.sectionTitle}>Recent Searches</Text>
                  <TouchableOpacity onPress={clearRecentSearches}>
                    <Text style={styles.clearText}>Clear</Text>
                  </TouchableOpacity>
                </View>
                {recentSearches.map((search, index) => (
                  <TouchableOpacity
                    key={index}
                    style={styles.recentItem}
                    onPress={() => handleSearch(search)}
                  >
                    <Ionicons name="time-outline" size={20} color="#666" />
                    <Text style={styles.recentText}>{search}</Text>
                    <TouchableOpacity
                      onPress={() => {
                        const updated = recentSearches.filter((_, i) => i !== index);
                        setRecentSearches(updated);
                      }}
                    >
                      <Ionicons name="close" size={18} color="#999" />
                    </TouchableOpacity>
                  </TouchableOpacity>
                ))}
              </View>
            )}

            {/* Categories */}
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Browse Categories</Text>
              <View style={styles.categoriesGrid}>
                {categories.map((category, index) => (
                  <TouchableOpacity
                    key={index}
                    style={styles.categoryCard}
                    onPress={() => handleSearch(category)}
                  >
                    <Ionicons name="apps" size={24} color="#4682B4" />
                    <Text style={styles.categoryText}>{category}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
          </>
        ) : (
          /* Search Results */
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>
              {isSearching ? 'Searching...' : `Results for "${searchQuery}"`}
            </Text>
            {searchResults.length > 0 ? (
              searchResults.map((result) => (
                <TouchableOpacity
                  key={result.id}
                  style={styles.resultCard}
                  onPress={() => handleResultPress(result)}
                >
                  <View style={styles.resultIcon}>
                    <Ionicons name={getResultIcon(result.type)} size={24} color="#4682B4" />
                  </View>
                  <View style={styles.resultInfo}>
                    <Text style={styles.resultName}>{result.name}</Text>
                    {result.subtitle && (
                      <Text style={styles.resultSubtitle}>{result.subtitle}</Text>
                    )}
                    {result.rating && (
                      <View style={styles.ratingContainer}>
                        <Ionicons name="star" size={14} color="#FFD700" />
                        <Text style={styles.ratingText}>{result.rating}</Text>
                      </View>
                    )}
                  </View>
                  {result.price && (
                    <Text style={styles.resultPrice}>₦{result.price.toLocaleString()}</Text>
                  )}
                  <Ionicons name="chevron-forward" size={20} color="#ccc" />
                </TouchableOpacity>
              ))
            ) : !isSearching ? (
              <View style={styles.emptyState}>
                <Ionicons name="search-outline" size={64} color="#ccc" />
                <Text style={styles.emptyText}>{searchError ? 'Search unavailable' : 'No results found'}</Text>
                <Text style={styles.emptySubtext}>{searchError || 'Try different keywords'}</Text>
              </View>
            ) : null}
          </View>
        )}
      </ScrollView>

      {/* Filter Modal */}
      <Modal
        animationType="slide"
        transparent={true}
        visible={showFilters}
        onRequestClose={() => setShowFilters(false)}
      >
        <TouchableWithoutFeedback onPress={() => setShowFilters(false)}>
          <View style={styles.modalOverlay}>
            <TouchableWithoutFeedback>
              <View style={styles.filterModal}>
                <View style={styles.filterHeader}>
                  <Text style={styles.filterTitle}>Filters</Text>
                  <TouchableOpacity onPress={() => setShowFilters(false)}>
                    <Ionicons name="close" size={24} color="#333" />
                  </TouchableOpacity>
                </View>
                <ScrollView style={styles.filterContent}>
                  {/* Price Filter */}
                  <View style={styles.filterSection}>
                    <Text style={styles.filterSectionTitle}>Price Range</Text>
                    <View style={styles.priceInputs}>
                      <View style={styles.priceInputContainer}>
                        <Text style={styles.priceLabel}>Min</Text>
                        <TextInput
                          style={styles.priceInput}
                          placeholder="0"
                          keyboardType="numeric"
                          value={minPrice}
                          onChangeText={setMinPrice}
                        />
                      </View>
                      <Text style={styles.priceSeparator}>-</Text>
                      <View style={styles.priceInputContainer}>
                        <Text style={styles.priceLabel}>Max</Text>
                        <TextInput
                          style={styles.priceInput}
                          placeholder="Unlimited"
                          keyboardType="numeric"
                          value={maxPrice}
                          onChangeText={setMaxPrice}
                        />
                      </View>
                    </View>
                  </View>

                  {/* Rating Filter */}
                  <View style={styles.filterSection}>
                    <Text style={styles.filterSectionTitle}>Minimum Rating</Text>
                    <View style={styles.ratingFilters}>
                      {[5, 4, 3, 2, 1].map((rating) => (
                        <TouchableOpacity
                          key={rating}
                          style={[
                            styles.ratingFilterChip,
                            selectedRating === rating && styles.ratingFilterChipActive,
                          ]}
                          onPress={() => setSelectedRating(rating)}
                        >
                          <Ionicons
                            name="star"
                            size={14}
                            color={selectedRating === rating ? '#fff' : '#4682B4'}
                          />
                          <Text
                            style={[
                              styles.ratingFilterText,
                              selectedRating === rating && styles.ratingFilterTextActive,
                            ]}
                          >
                            {rating}+
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  </View>

                  {/* Category Filter (example, can be expanded) */}
                  <View style={styles.filterSection}>
                    <Text style={styles.filterSectionTitle}>Categories</Text>
                    <View style={styles.categoryFilters}>
                      {categories.slice(1).map((category) => ( // Skip 'All' category
                        <TouchableOpacity
                          key={category}
                          style={[
                            styles.categoryFilterChip,
                            selectedCategory === category && styles.categoryFilterChipActive,
                          ]}
                          onPress={() => setSelectedCategory(
                            selectedCategory === category ? null : category
                          )}
                        >
                          <Text style={styles.categoryFilterText}>{category}</Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  </View>
                </ScrollView>
                <View style={styles.filterActions}>
                  <TouchableOpacity
                    style={styles.clearFiltersButton}
                    onPress={handleClearFilters}
                  >
                    <Text style={styles.clearFiltersText}>Clear All</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.applyFiltersButton}
                    onPress={handleApplyFilters}
                  >
                    <Text style={styles.applyFiltersText}>Apply</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </TouchableWithoutFeedback>
          </View>
        </TouchableWithoutFeedback>
      </Modal>
    </View>
  );
}

const { width } = Dimensions.get('window');

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f8f9fa',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    paddingHorizontal: 16,
    paddingTop: 60,
    paddingBottom: 16,
    gap: 12,
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
  },
  backButton: {
    padding: 4,
  },
  searchContainer: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f5f5f5',
    borderRadius: 25,
    paddingHorizontal: 16,
    paddingVertical: 10,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 16,
    color: '#333',
  },
  filterButton: {
    padding: 4,
  },
  content: {
    flex: 1,
  },
  section: {
    marginTop: 20,
    paddingHorizontal: 20,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#333',
    marginBottom: 12,
  },
  clearText: {
    fontSize: 14,
    color: '#4682B4',
    fontWeight: '500',
  },
  recentItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 8,
    marginBottom: 8,
    gap: 12,
  },
  recentText: {
    flex: 1,
    fontSize: 15,
    color: '#333',
  },
  suggestionsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  suggestionChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 20,
    gap: 6,
    borderWidth: 1,
    borderColor: '#e0e0e0',
  },
  suggestionText: {
    fontSize: 14,
    color: '#333',
  },
  categoriesGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  categoryCard: {
    width: (width - 52) / 2,
    backgroundColor: '#fff',
    padding: 20,
    borderRadius: 12,
    alignItems: 'center',
    gap: 8,
  },
  categoryText: {
    fontSize: 14,
    fontWeight: '500',
    color: '#333',
  },
  resultCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    padding: 16,
    borderRadius: 12,
    marginBottom: 12,
    gap: 12,
  },
  resultIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#E3F2FD',
    alignItems: 'center',
    justifyContent: 'center',
  },
  resultInfo: {
    flex: 1,
  },
  resultName: {
    fontSize: 16,
    fontWeight: '600',
    color: '#333',
    marginBottom: 4,
  },
  resultSubtitle: {
    fontSize: 13,
    color: '#666',
    marginBottom: 4,
  },
  ratingContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  ratingText: {
    fontSize: 13,
    color: '#666',
  },
  resultPrice: {
    fontSize: 16,
    fontWeight: '600',
    color: '#4682B4',
    marginRight: 8,
  },
  emptyState: {
    alignItems: 'center',
    paddingVertical: 60,
  },
  emptyText: {
    fontSize: 18,
    fontWeight: '600',
    color: '#999',
    marginTop: 16,
  },
  emptySubtext: {
    fontSize: 14,
    color: '#999',
    marginTop: 8,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'flex-end',
  },
  filterModal: {
    backgroundColor: '#fff',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    maxHeight: '80%',
  },
  filterHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 20,
    borderBottomWidth: 1,
    borderBottomColor: '#e0e0e0',
  },
  filterTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#333',
  },
  filterContent: {
    padding: 20,
  },
  filterSection: {
    marginBottom: 24,
  },
  filterSectionTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#333',
    marginBottom: 12,
  },
  priceInputs: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  priceInputContainer: {
    flex: 1,
  },
  priceLabel: {
    fontSize: 12,
    color: '#666',
    marginBottom: 4,
  },
  priceInput: {
    borderWidth: 1,
    borderColor: '#e0e0e0',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 16,
  },
  priceSeparator: {
    fontSize: 18,
    color: '#666',
  },
  ratingFilters: {
    flexDirection: 'row',
    gap: 8,
  },
  ratingFilterChip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#4682B4',
    gap: 4,
  },
  ratingFilterChipActive: {
    backgroundColor: '#4682B4',
  },
  ratingFilterText: {
    fontSize: 14,
    color: '#4682B4',
  },
  ratingFilterTextActive: {
    color: '#fff',
  },
  categoryFilters: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  categoryFilterChip: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: '#f5f5f5',
  },
  categoryFilterChipActive: {
    backgroundColor: '#4682B4',
  },
  categoryFilterText: {
    fontSize: 14,
    color: '#333',
  },
  filterActions: {
    flexDirection: 'row',
    padding: 20,
    gap: 12,
    borderTopWidth: 1,
    borderTopColor: '#e0e0e0',
  },
  clearFiltersButton: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#4682B4',
    alignItems: 'center',
  },
  clearFiltersText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#4682B4',
  },
  applyFiltersButton: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 8,
    backgroundColor: '#4682B4',
    alignItems: 'center',
  },
  applyFiltersText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#fff',
  },
});