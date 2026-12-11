import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '../lib/supabase';

interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: string;
}

export interface Notification {
  id: string;
  user_id: string;
  title: string;
  message: string;
  read: boolean;
  created_at: string;
  timestamp?: string;
  data?: Record<string, unknown>;
  role?: string;
  type?: 'order' | 'payment' | 'promotion' | 'system';
  action?: string;
}

export interface NotificationSettings {
  push_notifications?: boolean;
  email_notifications?: boolean;
  sms_notifications?: boolean;
  categories?: {
    orders: boolean;
    promotions: boolean;
    messages: boolean;
    updates: boolean;
  };
  quietHours?: {
    enabled: boolean;
    start: string;
    end: string;
  };
}

export interface ScheduledNotification {
  id: string;
  user_id: string;
  title: string;
  message: string;
  scheduled_at: string;
  status: 'pending' | 'sent' | 'cancelled';
  type?: string;
  data?: Record<string, unknown>;
}

class NotificationService {
  async getUnreadCount(role?: string): Promise<ApiResponse<{ count: number }>> {
    if (!supabase) return { success: false, error: 'Supabase is not configured' };
    const { data: sessionData } = await supabase.auth.getSession();
    const userId = sessionData.session?.user.id;
    if (!userId) return { success: true, data: { count: 0 } };
    const userRole = role ?? (await AsyncStorage.getItem('userRole')) ?? 'consumer';

    let query = supabase
      .from('notifications')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', userId)
      .eq('read', false)
      .eq('role', userRole);

    const { count, error } = await query;
    if (error) return { success: false, error: 'Failed to load unread notifications' };
    return { success: true, data: { count: count ?? 0 } };
  }

  subscribeToNotifications(
    userId: string,
    callback: (notification: Notification) => void,
  ): { unsubscribe: () => void } {
    if (!supabase) return { unsubscribe: () => undefined };
    const channel = supabase
      .channel(`legacy-notifications:${userId}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'notifications', filter: `user_id=eq.${userId}` },
        (payload) => callback(payload.new as Notification),
      )
      .subscribe();
    return { unsubscribe: () => { void supabase.removeChannel(channel); } };
  }

  async markAsRead(notificationId: string): Promise<ApiResponse<{ message: string }>> {
    if (!supabase) return { success: false, error: 'Supabase is not configured' };
    const { data: sessionData } = await supabase.auth.getSession();
    const userId = sessionData.session?.user.id;
    if (!userId) return { success: false, error: 'Authentication required' };
    const { error } = await supabase
      .from('notifications')
      .update({ read: true })
      .eq('id', notificationId)
      .eq('user_id', userId);
    return error
      ? { success: false, error: 'Failed to mark notification as read' }
      : { success: true, data: { message: 'Notification marked as read' } };
  }

  async markAllAsRead(): Promise<ApiResponse<{ message: string }>> {
    if (!supabase) return { success: false, error: 'Supabase is not configured' };
    const { data: sessionData } = await supabase.auth.getSession();
    const userId = sessionData.session?.user.id;
    if (!userId) return { success: false, error: 'Authentication required' };
    const { error } = await supabase
      .from('notifications')
      .update({ read: true })
      .eq('user_id', userId)
      .eq('read', false);
    return error
      ? { success: false, error: 'Failed to mark notifications as read' }
      : { success: true, data: { message: 'All notifications marked as read' } };
  }

  async getNotifications(
    page = 1,
    limit = 20,
  ): Promise<ApiResponse<Notification[]>> {
    if (!supabase) return { success: false, error: 'Supabase is not configured' };
    const { data: sessionData } = await supabase.auth.getSession();
    const userId = sessionData.session?.user.id;
    if (!userId) return { success: false, error: 'Authentication required' };
    const offset = Math.max(0, (page - 1) * limit);
    const { data, error } = await supabase
      .from('notifications')
      .select('id, user_id, title, message, type, data, read, created_at, role')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .range(offset, offset + limit - 1);
    if (error) return { success: false, error: 'Failed to load notifications' };
    return { success: true, data: (data ?? []) as Notification[] };
  }

  async deleteNotification(notificationId: string): Promise<ApiResponse<{ message: string }>> {
    if (!supabase) return { success: false, error: 'Supabase is not configured' };
    const { data: sessionData } = await supabase.auth.getSession();
    const userId = sessionData.session?.user.id;
    if (!userId) return { success: false, error: 'Authentication required' };
    const { error } = await supabase
      .from('notifications')
      .delete()
      .eq('id', notificationId)
      .eq('user_id', userId);
    return error
      ? { success: false, error: 'Failed to delete notification' }
      : { success: true, data: { message: 'Notification deleted' } };
  }

  async sendLocalNotification(): Promise<void> {
    return;
  }

  async registerForPushNotificationsAsync(): Promise<null> {
    return null;
  }
}

export const notificationService = new NotificationService();
