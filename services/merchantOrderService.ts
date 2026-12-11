import { supabase } from '../lib/supabase';
import { orderService, mapOrderRecord, type OrderRecord } from './orderService';

export type Order = OrderRecord;
export type OrderItem = OrderRecord['items'][number];

export interface OrderStats {
  pending: number;
  accepted: number;
  preparing: number;
  ready: number;
  in_transit: number;
  delivered_today: number;
  total_revenue_today: number;
}

export interface AvailableDriver {
  id: string;
  userId: string;
  name: string;
  phone: string;
  vehicleType: string;
  rating: number;
  completedDeliveries: number;
  status: 'available';
}

class MerchantOrderService {
  async getMerchantId(): Promise<{ success: boolean; merchantId?: string; error?: string }> {
    if (!supabase) return { success: false, error: 'Orders are unavailable while the app is not configured.' };
    const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
    if (sessionError) return { success: false, error: 'Unable to verify the merchant session.' };
    const userId = sessionData.session?.user.id;
    if (!userId) return { success: false, error: 'Please sign in to view merchant orders.' };

    const { data, error } = await supabase
      .from('merchants')
      .select('id')
      .eq('user_id', userId)
      .maybeSingle();
    if (error || !data) {
      if (error) console.error('Unable to resolve the current merchant profile:', error);
      return { success: false, error: 'Merchant profile not found.' };
    }
    return { success: true, merchantId: data.id };
  }

  async getOrders(status?: string): Promise<{ success: boolean; orders?: Order[]; error?: string }> {
    if (!supabase) return { success: false, error: 'Orders are unavailable while the app is not configured.' };
    const merchant = await this.getMerchantId();
    if (!merchant.success || !merchant.merchantId) return { success: false, error: merchant.error };

    let query = supabase
      .from('orders')
      .select('*, items:order_items(*)')
      .eq('merchant_id', merchant.merchantId)
      .order('created_at', { ascending: false });
    if (status) query = query.eq('status', status.toLowerCase());

    const { data, error } = await query;
    if (error) {
      console.error('Unable to load merchant orders:', error);
      return { success: false, error: 'Unable to load orders. Please try again.' };
    }
    return {
      success: true,
      orders: ((data ?? []) as unknown as OrderRecord[]).map(mapOrderRecord),
    };
  }

  async getOrderDetails(orderId: string): Promise<{ success: boolean; order?: Order; error?: string }> {
    if (!supabase) return { success: false, error: 'Orders are unavailable while the app is not configured.' };
    const merchant = await this.getMerchantId();
    if (!merchant.success || !merchant.merchantId) return { success: false, error: merchant.error };

    const { data, error } = await supabase
      .from('orders')
      .select('*, items:order_items(*)')
      .eq('id', orderId)
      .eq('merchant_id', merchant.merchantId)
      .maybeSingle();
    if (error || !data) {
      if (error) console.error('Unable to load merchant order details:', error);
      return { success: false, error: 'Order details could not be loaded.' };
    }
    return { success: true, order: mapOrderRecord(data as unknown as OrderRecord) };
  }

  async updateOrderStatus(
    orderId: string,
    status: Order['status'],
    notes?: string,
  ): Promise<{ success: boolean; error?: string }> {
    const result = await orderService.updateOrderStatus(orderId, status, notes);
    return result.success
      ? { success: true }
      : { success: false, error: result.error || 'Unable to update this order.' };
  }

  async acceptOrder(orderId: string): Promise<{ success: boolean; error?: string }> {
    return this.updateOrderStatus(orderId, 'accepted');
  }

  async rejectOrder(orderId: string, reason: string): Promise<{ success: boolean; error?: string }> {
    return this.updateOrderStatus(orderId, 'rejected', reason);
  }

  async cancelOrder(orderId: string, reason: string): Promise<{ success: boolean; error?: string }> {
    return this.updateOrderStatus(orderId, 'cancelled', reason);
  }

  async startPreparing(orderId: string): Promise<{ success: boolean; error?: string }> {
    return this.updateOrderStatus(orderId, 'preparing');
  }

  async markAsReady(orderId: string): Promise<{ success: boolean; error?: string }> {
    return this.updateOrderStatus(orderId, 'ready');
  }

  async assignDriver(_orderId: string, _driverUserId: string): Promise<{ success: boolean; error?: string }> {
    return {
      success: false,
      error: 'Merchant assignment is unavailable. Approved drivers claim ready orders.',
    };
  }

  async getAvailableDrivers(): Promise<{ success: boolean; drivers?: AvailableDriver[]; error?: string }> {
    return {
      success: false,
      error: 'Merchant assignment is unavailable. Approved drivers claim ready orders.',
    };
  }

  async getOrderStats(): Promise<{ success: boolean; stats?: OrderStats; error?: string }> {
    if (!supabase) return { success: false, error: 'Orders are unavailable while the app is not configured.' };
    const merchant = await this.getMerchantId();
    if (!merchant.success || !merchant.merchantId) return { success: false, error: merchant.error };

    const { data, error } = await supabase
      .from('orders')
      .select('status, subtotal, created_at')
      .eq('merchant_id', merchant.merchantId);
    if (error) {
      console.error('Unable to load merchant order statistics:', error);
      return { success: false, error: 'Unable to load order statistics.' };
    }

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const stats: OrderStats = {
      pending: 0,
      accepted: 0,
      preparing: 0,
      ready: 0,
      in_transit: 0,
      delivered_today: 0,
      total_revenue_today: 0,
    };

    for (const order of data ?? []) {
      const status = order.status.toLowerCase();
      const isToday = new Date(order.created_at) >= today;
      if (status === 'pending') stats.pending += 1;
      if (status === 'accepted') stats.accepted += 1;
      if (status === 'preparing') stats.preparing += 1;
      if (status === 'ready') stats.ready += 1;
      if (status === 'in_transit') stats.in_transit += 1;
      if (status === 'delivered' && isToday) {
        stats.delivered_today += 1;
        stats.total_revenue_today += Number(order.subtotal) || 0;
      }
    }

    return { success: true, stats };
  }
}

export const merchantOrderService = new MerchantOrderService();
