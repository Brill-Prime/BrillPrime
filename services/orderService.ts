import { supabase } from '../lib/supabase';
import type { ApiResponse, Order } from './types';

export type OrderStatus =
  | 'pending'
  | 'accepted'
  | 'preparing'
  | 'ready'
  | 'in_transit'
  | 'delivered'
  | 'cancelled'
  | 'rejected';

export interface DriverProfile {
  id: string;
  user_id: string;
  is_available: boolean;
  rating: number;
  total_deliveries: number;
  vehicle_type: string | null;
  vehicle_plate: string | null;
}

export interface OrderItemRecord {
  id: string;
  order_id: string;
  product_id: string | null;
  product_name: string;
  category: string | null;
  unit: string;
  image_url: string | null;
  quantity: number;
  unit_price: number;
  total_price: number;
  product?: {
    id: string | null;
    name: string;
    category: string | null;
    unit: string;
    image_url: string | null;
  };
}

export interface OrderRecord {
  id: string;
  order_number: string;
  checkout_id: string | null;
  user_id: string;
  merchant_id: string;
  driver_id: string | null;
  status: OrderStatus;
  subtotal: number;
  delivery_fee: number;
  service_fee: number;
  total_amount: number;
  payment_method: string;
  payment_status: string;
  delivery_address: string | null;
  delivery_latitude: number | null;
  delivery_longitude: number | null;
  delivered_at: string | null;
  notes: string | null;
  cancellation_reason: string | null;
  recipient_name: string | null;
  recipient_phone: string | null;
  customer_name_snapshot: string | null;
  customer_phone_snapshot: string | null;
  merchant_name_snapshot: string | null;
  merchant_phone_snapshot: string | null;
  merchant_address_snapshot: string | null;
  merchant_latitude_snapshot: number | null;
  merchant_longitude_snapshot: number | null;
  driver_name_snapshot: string | null;
  driver_phone_snapshot: string | null;
  created_at: string;
  updated_at: string;
  items: OrderItemRecord[];
  merchant?: {
    id: string;
    name: string;
    business_name: string;
    phone: string | null;
    phone_number: string | null;
    address: string | null;
    latitude: number | null;
    longitude: number | null;
  };
  consumer?: {
    id: string;
    full_name: string;
    first_name: string;
    last_name: string;
    phone_number: string | null;
  };
  driver?: {
    id: string;
    full_name: string;
    first_name: string;
    last_name: string;
    phone_number: string | null;
  } | null;
  merchantName: string;
  totalAmount: number;
  createdAt: string;
  deliveryAddress: string;
  quantity: number;
  unit: string;
  commodityType: string;
  estimatedDelivery?: string;
}

export interface CheckoutResult {
  checkout_id: string;
  orders: Array<{
    id: string;
    order_number: string;
    status: OrderStatus;
    total_amount: number;
  }>;
}

function getClient() {
  if (!supabase) throw new Error('Orders are unavailable while the app is not configured.');
  return supabase;
}

export function mapOrderRecord(row: OrderRecord): OrderRecord {
  const firstItem = row.items?.[0];
  const customerName = row.customer_name_snapshot || 'Customer';
  const [firstName = '', ...lastNameParts] = customerName.split(' ');
  const merchantName = row.merchant_name_snapshot || 'Merchant';
  const driverName = row.driver_name_snapshot || row.driver?.full_name || '';
  const [driverFirstName = '', ...driverLastNameParts] = driverName.split(' ');

  return {
    ...row,
    status: row.status,
    subtotal: Number(row.subtotal) || 0,
    delivery_fee: Number(row.delivery_fee) || 0,
    service_fee: Number(row.service_fee) || 0,
    total_amount: Number(row.total_amount) || 0,
    merchantName,
    totalAmount: Number(row.total_amount) || 0,
    createdAt: row.created_at,
    deliveryAddress: row.delivery_address || '',
    quantity: firstItem?.quantity ?? 0,
    unit: firstItem?.unit || '',
    commodityType: firstItem?.category || 'general',
    merchant: {
      id: row.merchant_id,
      name: merchantName,
      business_name: merchantName,
      phone: row.merchant_phone_snapshot,
      phone_number: row.merchant_phone_snapshot,
      address: row.merchant_address_snapshot,
      latitude: row.merchant_latitude_snapshot,
      longitude: row.merchant_longitude_snapshot,
    },
    consumer: {
      id: row.user_id,
      full_name: customerName,
      first_name: firstName,
      last_name: lastNameParts.join(' '),
      phone_number: row.customer_phone_snapshot,
    },
    driver: row.driver_id
      ? {
          id: row.driver_id,
          full_name: driverName || 'Driver',
          first_name: driverFirstName,
          last_name: driverLastNameParts.join(' '),
          phone_number: row.driver_phone_snapshot || row.driver?.phone_number || null,
        }
      : null,
    items: (row.items ?? []).map((item) => ({
      ...item,
      unit_price: Number(item.unit_price) || 0,
      total_price: Number(item.total_price) || 0,
      product: {
        id: item.product_id,
        name: item.product_name,
        category: item.category,
        unit: item.unit,
        image_url: item.image_url,
      },
    })),
  };
}

function makeError(message: string): ApiResponse<never> {
  return { success: false, error: message };
}

async function getFunctionError(error: { message?: string; context?: unknown }): Promise<{ message: string; code?: string }> {
  const context = error.context;
  if (context instanceof Response) {
    try {
      const body = await context.clone().json() as { error?: unknown; code?: unknown };
      return {
        message: typeof body.error === 'string' ? body.error : 'Unable to update this order. Please try again.',
        code: typeof body.code === 'string' ? body.code : undefined,
      };
    } catch {
      return { message: 'Unable to connect. Please try again.' };
    }
  }
  return { message: 'Unable to connect. Please try again.' };
}

function makeIdempotencyKey(): string {
  const uuid = globalThis.crypto?.randomUUID?.();
  if (uuid) return `checkout-${uuid}`;
  return `checkout-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`;
}

class OrderService {
  async getInternalUserId(): Promise<string | null> {
    if (!supabase) return null;
    const { data, error } = await supabase.auth.getSession();
    if (error) {
      console.error('Unable to read the current order session:', error);
      return null;
    }
    return data.session?.user.id ?? null;
  }

  async getInternalDriverId(): Promise<string | null> {
    const userId = await this.getInternalUserId();
    if (!userId || !supabase) return null;

    const { data, error } = await supabase
      .from('drivers')
      .select('id')
      .eq('user_id', userId)
      .maybeSingle();
    if (error) {
      console.error('Unable to resolve the current driver profile:', error);
      return null;
    }
    return data?.id ?? null;
  }

  async getInternalDriverUserId(): Promise<string | null> {
    const userId = await this.getInternalUserId();
    if (!userId || !supabase) return null;

    const { data, error } = await supabase
      .from('drivers')
      .select('user_id')
      .eq('user_id', userId)
      .maybeSingle();
    if (error) {
      console.error('Unable to resolve the current driver account:', error);
      return null;
    }
    return data?.user_id ?? null;
  }

  async getDriverProfile(): Promise<ApiResponse<DriverProfile>> {
    const userId = await this.getInternalUserId();
    if (!userId || !supabase) return makeError('Driver profile not found.');

    const { data, error } = await supabase
      .from('drivers')
      .select('id, user_id, is_available, rating, total_deliveries, vehicle_type, vehicle_plate')
      .eq('user_id', userId)
      .maybeSingle();
    if (error) return makeError('Unable to load the driver profile.');
    if (!data) return makeError('Driver profile not found.');
    return { success: true, data: data as DriverProfile };
  }

  async setDriverAvailability(isAvailable: boolean): Promise<ApiResponse<void>> {
    const userId = await this.getInternalUserId();
    if (!userId || !supabase) return makeError('Driver profile not found.');

    const { data, error } = await supabase
      .from('drivers')
      .update({ is_available: isAvailable })
      .eq('user_id', userId)
      .select('id')
      .maybeSingle();
    if (error) return makeError('Unable to update driver availability.');
    if (!data) return makeError('Driver profile not found.');
    return { success: true };
  }

  async getUserOrders(filters?: {
    status?: string;
    limit?: number;
    offset?: number;
  }): Promise<ApiResponse<{ orders: OrderRecord[]; total: number }>> {
    const userId = await this.getInternalUserId();
    if (!userId || !supabase) return makeError('Please sign in to view your orders.');

    let query = supabase
      .from('orders')
      .select('*, items:order_items(*)')
      .eq('user_id', userId)
      .order('created_at', { ascending: false });

    if (filters?.status) query = query.eq('status', filters.status.toLowerCase());
    if (filters?.limit) query = query.limit(filters.limit);
    if (filters?.offset !== undefined) {
      const limit = filters.limit ?? 20;
      query = query.range(filters.offset, filters.offset + limit - 1);
    }

    const { data, error } = await query;
    if (error) {
      console.error('Unable to load the consumer order list:', error);
      return makeError('Unable to load your orders. Please try again.');
    }
    const orders = ((data ?? []) as unknown as OrderRecord[]).map(mapOrderRecord);
    return { success: true, data: { orders, total: orders.length } };
  }

  async getDriverOrders(filters?: { status?: string }): Promise<ApiResponse<{ orders: OrderRecord[]; total: number }>> {
    const userId = await this.getInternalUserId();
    if (!userId || !supabase) return makeError('Please sign in to view delivery orders.');

    let query = supabase
      .from('orders')
      .select('*, items:order_items(*)')
      .eq('driver_id', userId)
      .order('created_at', { ascending: false });
    if (filters?.status) query = query.eq('status', filters.status.toLowerCase());

    const { data, error } = await query;
    if (error) {
      console.error('Unable to load assigned delivery orders:', error);
      return makeError('Unable to load delivery orders. Please try again.');
    }
    const orders = ((data ?? []) as unknown as OrderRecord[]).map(mapOrderRecord);
    return { success: true, data: { orders, total: orders.length } };
  }

  async getOrder(orderId: string): Promise<ApiResponse<OrderRecord>> {
    if (!orderId || !supabase) return makeError('Order not found.');
    const { data, error } = await supabase
      .from('orders')
      .select('*, items:order_items(*)')
      .eq('id', orderId)
      .maybeSingle();
    if (error) {
      console.error('Unable to load order details:', error);
      return makeError('Order details could not be loaded.');
    }
    if (!data) return makeError('Order not found.');
    return { success: true, data: mapOrderRecord(data as unknown as OrderRecord) };
  }

  async updateDeliveryAddress(orderId: string, address: string): Promise<ApiResponse<void>> {
    return this.invokeCommand('change_address', {
      orderId,
      address: address.trim(),
    });
  }

  async updateDeliveryNotes(orderId: string, notes: string): Promise<ApiResponse<void>> {
    return this.invokeCommand('change_notes', { orderId, notes: notes.trim() });
  }

  async updateOrderStatus(orderId: string, status: OrderStatus, notes?: string): Promise<ApiResponse<void>> {
    return this.invokeCommand('transition', { orderId, status, notes });
  }

  async cancelOrder(orderId: string, reason = ''): Promise<ApiResponse<void>> {
    return this.invokeCommand('cancel', { orderId, reason });
  }

  async createOrdersFromCart(input: {
    idempotencyKey: string;
    deliveryAddress: string;
    notes?: string;
    recipientName?: string;
    recipientPhone?: string;
    requireSingleItem?: boolean;
  }): Promise<ApiResponse<CheckoutResult>> {
    if (!supabase) return makeError('Orders are unavailable while the app is not configured.');
    const { data, error } = await supabase.functions.invoke<CheckoutResult>('create-order', {
      body: {
        ...input,
        paymentMethod: 'cash',
      },
    });
    if (error) {
      const failure = await getFunctionError(error);
      return { success: false, error: failure.message };
    }
    if (!data || !Array.isArray(data.orders) || data.orders.length === 0) {
      return makeError('The server did not return a valid order. Please refresh your orders.');
    }
    return { success: true, data };
  }

  newIdempotencyKey(): string {
    return makeIdempotencyKey();
  }

  async trackOrder(orderId: string): Promise<ApiResponse<{
    order: OrderRecord;
    tracking: {
      status: OrderStatus;
      driverInfo?: {
        id: string;
        name: string;
        phone?: string;
        location?: { latitude: number; longitude: number };
      };
    };
  }>> {
    const response = await this.getOrder(orderId);
    if (!response.success || !response.data) return makeError(response.error || 'Order not found.');

    const order = response.data;
    return {
      success: true,
      data: {
        order,
        tracking: {
          status: order.status,
          driverInfo: order.driver_id
            ? {
                id: order.driver_id,
                name: order.driver?.full_name || 'Driver',
                phone: order.driver?.phone_number || undefined,
              }
            : undefined,
        },
      },
    };
  }

  async getAvailableOrders(): Promise<ApiResponse<{ orders: OrderRecord[] }>> {
    if (!supabase) return makeError('Delivery orders are unavailable while the app is not configured.');
    const { data, error } = await supabase
      .from('orders')
      .select('*, items:order_items(*)')
      .eq('status', 'ready')
      .is('driver_id', null)
      .order('created_at', { ascending: false });

    if (error) {
      console.error('Unable to load available delivery orders:', error);
      return makeError('Unable to load available orders. Please try again.');
    }
    const orders = ((data ?? []) as unknown as OrderRecord[]).map(mapOrderRecord);
    return { success: true, data: { orders } };
  }

  async claimOrder(orderId: string): Promise<{ success: boolean; alreadyClaimed?: boolean; error?: string }> {
    const response = await this.invokeCommand('claim', { orderId });
    if (response.success) return { success: true };
    return {
      success: false,
      alreadyClaimed: response.code === 'ORDER_ALREADY_CLAIMED',
      error: response.error,
    };
  }

  async getOrderSummary(): Promise<ApiResponse<{
    totalOrders: number;
    completedOrders: number;
    pendingOrders: number;
    totalSpent: number;
  }>> {
    const result = await this.getUserOrders();
    if (!result.success || !result.data) return makeError(result.error || 'Unable to load your order summary.');
    const orders = result.data.orders;
    return {
      success: true,
      data: {
        totalOrders: orders.length,
        completedOrders: orders.filter((order) => order.status === 'delivered').length,
        pendingOrders: orders.filter((order) => !['delivered', 'cancelled', 'rejected'].includes(order.status)).length,
        totalSpent: orders
          .filter((order) => order.status === 'delivered')
          .reduce((sum, order) => sum + order.total_amount, 0),
      },
    };
  }

  private async invokeCommand(action: string, fields: Record<string, unknown>): Promise<ApiResponse<void> & { code?: string }> {
    if (!supabase) return makeError('Orders are unavailable while the app is not configured.');
    const { error } = await supabase.functions.invoke('order-command', {
      body: { action, ...fields },
    });
    if (error) {
      const failure = await getFunctionError(error);
      return { success: false, error: failure.message, code: failure.code };
    }
    return { success: true };
  }
}

export const orderService = new OrderService();

export type { Order };
