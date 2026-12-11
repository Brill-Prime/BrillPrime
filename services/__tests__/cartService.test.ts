jest.mock('../../lib/supabase', () => ({
  supabase: {
    auth: {
      getSession: jest.fn(),
    },
    from: jest.fn(),
    rpc: jest.fn(),
  },
}));

import { supabase } from '../../lib/supabase';
import { cartService } from '../cartService';

const mockSupabase = supabase as unknown as {
  auth: { getSession: jest.Mock };
  from: jest.Mock;
  rpc: jest.Mock;
};

function createQuery(result: { data?: unknown; error: unknown }) {
  const query = {
    select: jest.fn(() => query),
    update: jest.fn(() => query),
    delete: jest.fn(() => query),
    eq: jest.fn(() => query),
    order: jest.fn(() => query),
    then: (
      resolve: (value: typeof result) => unknown,
      reject: (reason: unknown) => unknown,
    ) => Promise.resolve(result).then(resolve, reject),
  };
  return query;
}

describe('cartService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockSupabase.auth.getSession.mockResolvedValue({
      data: { session: { user: { id: 'consumer-1' } } },
      error: null,
    });
    mockSupabase.rpc.mockResolvedValue({ error: null });
  });

  it('loads cart references with catalog-derived fields for the signed-in user', async () => {
    const query = createQuery({
      data: [
        {
          id: 'cart-row-1',
          product_id: 'product-1',
          quantity: 2,
          products: {
            id: 'product-1',
            name: 'Rice',
            category: 'groceries',
            unit: 'kg',
            price: '125.50',
            stock_quantity: 5,
            image_url: 'https://example.test/rice.png',
            merchant_id: 'merchant-1',
            is_available: true,
            merchants: { id: 'merchant-1', name: 'Market', status: 'active' },
          },
        },
        {
          id: 'cart-row-2',
          product_id: 'product-2',
          quantity: 1,
          products: {
            id: 'product-2',
            name: 'Beans',
            category: 'groceries',
            unit: 'kg',
            price: '80',
            stock_quantity: 4,
            image_url: null,
            merchant_id: 'merchant-2',
            is_available: false,
            merchants: { id: 'merchant-2', name: 'Store', status: 'active' },
          },
        },
      ],
      error: null,
    });

    mockSupabase.from.mockReturnValue(query);

    await expect(cartService.getCartItems()).resolves.toEqual([
      {
        id: 'cart-row-1',
        commodityId: 'product-1',
        commodityName: 'Rice',
        merchantId: 'merchant-1',
        merchantName: 'Market',
        price: 125.5,
        quantity: 2,
        unit: 'kg',
        category: 'groceries',
        image: 'https://example.test/rice.png',
        isAvailable: true,
      },
      {
        id: 'cart-row-2',
        commodityId: 'product-2',
        commodityName: 'Beans',
        merchantId: 'merchant-2',
        merchantName: 'Store',
        price: null,
        quantity: 1,
        unit: 'kg',
        category: 'groceries',
        image: null,
        isAvailable: false,
      },
    ]);

    expect(query.eq).toHaveBeenCalledWith('user_id', 'consumer-1');
  });

  it('marks a cart item unavailable when its quantity exceeds current stock', async () => {
    const query = createQuery({
      data: [{
        id: 'cart-row-1',
        product_id: 'product-1',
        quantity: 3,
        products: {
          id: 'product-1',
          name: 'Rice',
          category: 'groceries',
          unit: 'kg',
          price: '125.50',
          stock_quantity: 2,
          image_url: null,
          merchant_id: 'merchant-1',
          is_available: true,
          merchants: { id: 'merchant-1', name: 'Market', status: 'active' },
        },
      }],
      error: null,
    });
    mockSupabase.from.mockReturnValue(query);

    await expect(cartService.getCartItems()).resolves.toEqual([
      expect.objectContaining({
        commodityId: 'product-1',
        price: null,
        isAvailable: false,
      }),
    ]);
  });

  it('uses the atomic add operation and rejects invalid quantities', async () => {
    await cartService.addToCart('product-1', 3);

    expect(mockSupabase.rpc).toHaveBeenCalledWith('cart_add_item', {
      p_product_id: 'product-1',
      p_quantity: 3,
    });
    expect(mockSupabase.rpc.mock.calls[0][1]).not.toHaveProperty('user_id');

    await expect(cartService.addToCart('product-1', 100)).rejects.toThrow(
      'Cart quantity is outside the allowed range.',
    );
    expect(mockSupabase.rpc).toHaveBeenCalledTimes(1);
  });

  it('limits updates and deletes to the authenticated user', async () => {
    const query = createQuery({ data: [], error: null });
    mockSupabase.from.mockReturnValue(query);

    await cartService.updateQuantity('cart-row-1', 4);
    await cartService.removeFromCart('cart-row-1');
    await cartService.clearCart();

    expect(mockSupabase.from).toHaveBeenCalledTimes(3);
    expect(query.eq.mock.calls).toEqual([
      ['id', 'cart-row-1'],
      ['user_id', 'consumer-1'],
      ['id', 'cart-row-1'],
      ['user_id', 'consumer-1'],
      ['user_id', 'consumer-1'],
    ]);
  });
});
