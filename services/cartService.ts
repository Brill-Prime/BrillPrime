import { supabase } from '../lib/supabase';

export const MAX_CART_QUANTITY = 99;

export interface CartItem {
  id: string;
  commodityId: string;
  commodityName: string;
  merchantId: string;
  merchantName: string;
  price: number | null;
  quantity: number;
  unit: string;
  category: string;
  image: string | null;
  isAvailable: boolean;
}

interface RelatedMerchant {
  id: string;
  name: string;
  status: string;
}

interface RelatedProduct {
  id: string;
  name: string;
  category: string;
  unit: string;
  price: number | string;
  stock_quantity: number;
  image_url: string | null;
  merchant_id: string;
  is_available: boolean;
  merchants: RelatedMerchant | RelatedMerchant[] | null;
}

interface CartRow {
  id: string;
  product_id: string;
  quantity: number;
  products: RelatedProduct | RelatedProduct[] | null;
}

class CartService {
  private getClient() {
    if (!supabase) {
      throw new Error('Supabase is not configured.');
    }
    return supabase;
  }

  private async getCurrentUserId(): Promise<string | null> {
    const client = this.getClient();
    const { data, error } = await client.auth.getSession();
    if (error) throw error;
    return data.session?.user.id ?? null;
  }

  private validateQuantity(quantity: number): void {
    if (
      !Number.isInteger(quantity) ||
      quantity < 1 ||
      quantity > MAX_CART_QUANTITY
    ) {
      throw new Error('Cart quantity is outside the allowed range.');
    }
  }

  async getCartItems(): Promise<CartItem[]> {
    const client = this.getClient();
    const userId = await this.getCurrentUserId();
    if (!userId) return [];

    const { data, error } = await client
      .from('cart_items')
      .select(`
        id,
        product_id,
        quantity,
        products (
          id,
          name,
          category,
          unit,
          price,
          stock_quantity,
          image_url,
          merchant_id,
          is_available,
          merchants (
            id,
            name,
            status
          )
        )
      `)
      .eq('user_id', userId)
      .order('created_at', { ascending: true });

    if (error) throw error;

    return ((data ?? []) as CartRow[]).map((row) => {
      const product = Array.isArray(row.products)
        ? row.products[0] ?? null
        : row.products;
      const merchant = product
        ? Array.isArray(product.merchants)
          ? product.merchants[0] ?? null
          : product.merchants
        : null;
      const isAvailable = Boolean(
        product?.is_available &&
        merchant?.status === 'active' &&
        product.stock_quantity >= row.quantity,
      );

      return {
        id: row.id,
        commodityId: row.product_id,
        commodityName: product?.name ?? 'Unavailable item',
        merchantId: product?.merchant_id ?? '',
        merchantName: merchant?.name ?? '',
        price:
          isAvailable && product
            ? Number(product.price)
            : null,
        quantity: row.quantity,
        unit: product?.unit ?? '',
        category: product?.category ?? 'product',
        image: product?.image_url ?? null,
        isAvailable,
      };
    });
  }

  async addToCart(productId: string, quantity = 1): Promise<void> {
    this.validateQuantity(quantity);
    if (!productId) throw new Error('A product is required.');

    const client = this.getClient();
    const userId = await this.getCurrentUserId();
    if (!userId) throw new Error('Authentication is required.');

    const { error } = await client.rpc('cart_add_item', {
      p_product_id: productId,
      p_quantity: quantity,
    });
    if (error) throw error;
  }

  async updateQuantity(itemId: string, quantity: number): Promise<void> {
    this.validateQuantity(quantity);

    const client = this.getClient();
    const userId = await this.getCurrentUserId();
    if (!userId) throw new Error('Authentication is required.');

    const { error } = await client
      .from('cart_items')
      .update({ quantity })
      .eq('id', itemId)
      .eq('user_id', userId);
    if (error) throw error;
  }

  async removeFromCart(itemId: string): Promise<void> {
    const client = this.getClient();
    const userId = await this.getCurrentUserId();
    if (!userId) throw new Error('Authentication is required.');

    const { error } = await client
      .from('cart_items')
      .delete()
      .eq('id', itemId)
      .eq('user_id', userId);
    if (error) throw error;
  }

  async clearCart(): Promise<void> {
    const client = this.getClient();
    const userId = await this.getCurrentUserId();
    if (!userId) throw new Error('Authentication is required.');

    const { error } = await client
      .from('cart_items')
      .delete()
      .eq('user_id', userId);
    if (error) throw error;
  }

  async getCartItemCount(): Promise<number> {
    const items = await this.getCartItems();
    return items.reduce((count, item) => count + item.quantity, 0);
  }

  async getCartTotal(): Promise<number> {
    const items = await this.getCartItems();
    return items.reduce(
      (total, item) =>
        item.isAvailable && item.price !== null
          ? total + item.price * item.quantity
          : total,
      0,
    );
  }
}

export const cartService = new CartService();
