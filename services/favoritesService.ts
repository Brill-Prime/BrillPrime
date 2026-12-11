import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '../lib/supabase';

export interface FavoriteItem {
  id: string;
  userId: string;
  itemId: string;
  itemType: 'merchant' | 'commodity';
  createdAt: string;
  name: string;
  merchant: string;
  image: { uri: string } | number;
  price: number;
  rating: number;
}

class FavoritesService {
  private async getUserId(): Promise<string | null> {
    if (!supabase) return null;
    const { data } = await supabase.auth.getSession();
    return data.session?.user.id ?? null;
  }

  async getFavorites(): Promise<{ success: boolean; data?: FavoriteItem[]; error?: string }> {
    const userId = await this.getUserId();
    if (!supabase || !userId) return { success: false, error: 'Authentication required' };
    const { data, error } = await supabase
      .from('favourites')
      .select('id, item_type, item_id, created_at')
      .eq('user_id', userId)
      .order('created_at', { ascending: false });
    if (error) return { success: false, error: 'Failed to load favorites' };
    const favorites = (data ?? []).map((row) => ({
      id: row.id,
      userId,
      itemId: row.item_id,
      itemType: row.item_type as 'merchant' | 'commodity',
      createdAt: row.created_at,
      name: row.item_type === 'merchant' ? 'Merchant' : 'Product',
      merchant: '',
      image: require('../assets/images/generated-icon.png'),
      price: 0,
      rating: 0,
    }));
    await AsyncStorage.setItem(`user_favorites:${userId}`, JSON.stringify(favorites));
    return { success: true, data: favorites };
  }

  async addFavorite(itemId: string, itemType: 'merchant' | 'commodity') {
    const userId = await this.getUserId();
    if (!supabase || !userId) return { success: false, error: 'Authentication required' };
    const { error } = await supabase
      .from('favourites')
      .insert({ user_id: userId, item_type: itemType, item_id: itemId });
    if (error && error.code !== '23505') {
      return { success: false, error: 'Failed to add favorite' };
    }
    return { success: true };
  }

  async removeFavorite(itemId: string) {
    const userId = await this.getUserId();
    if (!supabase || !userId) return { success: false, error: 'Authentication required' };
    const { error } = await supabase
      .from('favourites')
      .delete()
      .eq('user_id', userId)
      .eq('item_id', itemId);
    return error
      ? { success: false, error: 'Failed to remove favorite' }
      : { success: true };
  }

  async isFavorite(itemId: string): Promise<boolean> {
    const result = await this.getFavorites();
    return Boolean(result.success && result.data?.some((item) => item.itemId === itemId));
  }
}

export const favoritesService = new FavoritesService();
