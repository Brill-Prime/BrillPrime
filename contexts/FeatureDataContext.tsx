import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { AppState } from 'react-native';
import { useAuthStatus } from '../features/auth/authStatus';
import { supabase } from '../lib/supabase';
import {
  cartService,
  MAX_CART_QUANTITY,
  type CartItem,
} from '../services/cartService';

export interface AppSettings {
  pushNotifications: boolean;
  emailNotifications: boolean;
  smsNotifications: boolean;
  locationTracking: boolean;
  autoAcceptOrders: boolean;
  soundAlerts: boolean;
  vibration: boolean;
  darkMode: boolean;
  notificationCategories: {
    orders: boolean;
    promotions: boolean;
    messages: boolean;
    updates: boolean;
  };
  quietHours: {
    enabled: boolean;
    start: string;
    end: string;
  };
}

export interface FavouriteItem {
  id: string;
  itemId: string;
  itemType: 'merchant' | 'commodity' | string;
  name: string;
  price: number;
  image: { uri: string } | number;
  merchant: string;
  rating: number;
  category?: string;
  createdAt: string;
}

export interface AppNotification {
  id: string;
  title: string;
  message: string;
  type?: 'order' | 'payment' | 'system' | 'promotion';
  timestamp: string;
  read: boolean;
  action?: string;
  createdAt: string;
  data?: Record<string, unknown>;
  role?: string;
}

interface FeatureDataContextValue {
  settings: AppSettings;
  favourites: FavouriteItem[];
  notifications: AppNotification[];
  cartItems: CartItem[];
  cartCount: number;
  cartLoading: boolean;
  cartLoadError: boolean;
  ordersRevision: number;
  chatRevision: number;
  supportTicketsRevision: number;
  unreadCount: number;
  loading: boolean;
  refresh: () => Promise<void>;
  refreshCart: () => Promise<void>;
  addCartItem: (productId: string, quantity?: number) => Promise<void>;
  updateCartItemQuantity: (itemId: string, quantity: number) => Promise<void>;
  removeCartItem: (itemId: string) => Promise<void>;
  clearCartItems: () => Promise<void>;
  updateSettings: (patch: Partial<AppSettings>) => Promise<void>;
  resetSettings: () => Promise<void>;
  addFavourite: (itemId: string, itemType: FavouriteItem['itemType']) => Promise<void>;
  removeFavourite: (itemId: string, itemType?: FavouriteItem['itemType']) => Promise<void>;
  markNotificationRead: (id: string) => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;
  deleteNotification: (id: string) => Promise<void>;
  clearNotifications: () => Promise<void>;
}

const defaultSettings: AppSettings = {
  pushNotifications: true,
  emailNotifications: true,
  smsNotifications: false,
  locationTracking: true,
  autoAcceptOrders: false,
  soundAlerts: true,
  vibration: true,
  darkMode: false,
  notificationCategories: {
    orders: true,
    promotions: false,
    messages: true,
    updates: true,
  },
  quietHours: {
    enabled: false,
    start: '22:00',
    end: '08:00',
  },
};

const FeatureDataContext = createContext<FeatureDataContextValue | undefined>(undefined);
let channelSequence = 0;

export function mapSettings(row: Record<string, unknown> | null): AppSettings {
  if (!row) return defaultSettings;
  const categories = row.notification_categories as Partial<AppSettings['notificationCategories']> | null;
  const quietHours = row.quiet_hours as Partial<AppSettings['quietHours']> | null;
  return {
    pushNotifications: row.push_notifications !== false,
    emailNotifications: row.email_notifications !== false,
    smsNotifications: row.sms_notifications === true,
    locationTracking: row.location_tracking !== false,
    autoAcceptOrders: row.auto_accept_orders === true,
    soundAlerts: row.sound_alerts !== false,
    vibration: row.vibration !== false,
    darkMode: row.dark_mode === true,
    notificationCategories: {
      orders: categories?.orders !== false,
      promotions: categories?.promotions === true,
      messages: categories?.messages !== false,
      updates: categories?.updates !== false,
    },
    quietHours: {
      enabled: quietHours?.enabled === true,
      start: typeof quietHours?.start === 'string' ? quietHours.start : '22:00',
      end: typeof quietHours?.end === 'string' ? quietHours.end : '08:00',
    },
  };
}

function toDatabaseSettings(settings: AppSettings): Record<string, unknown> {
  return {
    push_notifications: settings.pushNotifications,
    email_notifications: settings.emailNotifications,
    sms_notifications: settings.smsNotifications,
    location_tracking: settings.locationTracking,
    auto_accept_orders: settings.autoAcceptOrders,
    sound_alerts: settings.soundAlerts,
    vibration: settings.vibration,
    dark_mode: settings.darkMode,
    notification_categories: settings.notificationCategories,
    quiet_hours: settings.quietHours,
  };
}

export function computeUnreadCount(notifications: { read: boolean }[]): number {
  return notifications.filter((notification) => !notification.read).length;
}

export function realtimeDeleteRequiresRefetch(eventType: string): boolean {
  return eventType === 'DELETE';
}

export function FeatureDataProvider({ children }: { children: React.ReactNode }) {
  const { session, initialized, role } = useAuthStatus();
  const userId = session?.user.id ?? null;
  const [settings, setSettings] = useState<AppSettings>(defaultSettings);
  const [favourites, setFavourites] = useState<FavouriteItem[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [cartItems, setCartItems] = useState<CartItem[]>([]);
  const [cartOwnerId, setCartOwnerId] = useState<string | null>(null);
  const [cartLoading, setCartLoading] = useState(true);
  const [cartLoadError, setCartLoadError] = useState(false);
  const [ordersRevision, setOrdersRevision] = useState(0);
  const [chatRevision, setChatRevision] = useState(0);
  const [supportTicketsRevision, setSupportTicketsRevision] = useState(0);
  const [loading, setLoading] = useState(true);
  const activeUserRef = useRef<string | null>(null);
  const cartItemsRef = useRef<CartItem[]>([]);
  const cartOwnerRef = useRef<string | null>(null);
  const cartMutationQueueRef = useRef<Promise<void>>(Promise.resolve());

  const setCartSnapshot = useCallback((items: CartItem[], ownerId: string | null) => {
    cartItemsRef.current = items;
    cartOwnerRef.current = ownerId;
    setCartItems(items);
    setCartOwnerId(ownerId);
  }, []);

  const clearUserState = useCallback(() => {
    setSettings(defaultSettings);
    setFavourites([]);
    setNotifications([]);
    setCartSnapshot([], null);
    setCartLoadError(false);
    setChatRevision(0);
    setSupportTicketsRevision(0);
    setCartLoading(false);
    setLoading(false);
  }, [setCartSnapshot]);

  const refreshSettings = useCallback(async (activeUserId: string) => {
    if (!supabase) return;
    const { data, error } = await supabase
      .from('user_settings')
      .select('*')
      .eq('user_id', activeUserId)
      .maybeSingle();
    if (error) throw error;
    if (activeUserRef.current === activeUserId) setSettings(mapSettings(data));
  }, []);

  const refreshFavourites = useCallback(async (activeUserId: string) => {
    if (!supabase) return;
    const { data, error } = await supabase
      .from('favourites')
      .select('id, item_type, item_id, created_at')
      .eq('user_id', activeUserId)
      .order('created_at', { ascending: false });
    if (error) throw error;
    if (activeUserRef.current !== activeUserId) return;
    setFavourites((data ?? []).map((row) => ({
      id: row.id,
      itemId: row.item_id,
      itemType: row.item_type,
      name: row.item_type === 'merchant' ? 'Merchant' : 'Product',
      merchant: '',
      price: 0,
      image: require('../assets/images/generated-icon.png'),
      rating: 0,
      createdAt: row.created_at,
    })));
  }, []);

  const refreshNotifications = useCallback(async (activeUserId: string) => {
    if (!supabase) return;
    const { data, error } = await supabase
      .from('notifications')
      .select('id, title, message, type, data, read, created_at, role')
      .eq('user_id', activeUserId)
      .order('created_at', { ascending: false })
      .limit(50);
    if (error) throw error;
    if (activeUserRef.current !== activeUserId) return;
    setNotifications((data ?? []).map((row) => ({
      id: row.id,
      title: row.title,
      message: row.message,
      type: row.type as AppNotification['type'],
      timestamp: row.created_at,
      read: row.read,
      createdAt: row.created_at,
      data: row.data ?? {},
      role: row.role,
      action: typeof row.data?.action === 'string' ? row.data.action : undefined,
    })));
  }, []);

  const refreshCart = useCallback(async () => {
    if (!initialized || !userId || role !== 'consumer') {
      if (!userId || role !== 'consumer') {
        setCartSnapshot([], null);
        setCartLoadError(false);
        setCartLoading(false);
      }
      return;
    }

    setCartLoading(true);
    setCartLoadError(false);
    try {
      const items = await cartService.getCartItems();
      if (activeUserRef.current === userId) {
        setCartSnapshot(items, userId);
        setCartLoadError(false);
      }
    } catch (error) {
      if (activeUserRef.current === userId) {
        setCartLoadError(true);
      }
      console.error('Unable to refresh the cart:', error);
      throw error;
    } finally {
      if (activeUserRef.current === userId) {
        setCartLoading(false);
      }
    }
  }, [initialized, role, setCartSnapshot, userId]);

  const refresh = useCallback(async () => {
    if (!initialized || !userId) {
      clearUserState();
      return;
    }
    setLoading(true);
    try {
      await Promise.all([
        refreshSettings(userId),
        refreshFavourites(userId),
        refreshNotifications(userId),
        refreshCart(),
      ]);
    } catch (error) {
      console.error('Unable to refresh signed-in feature data:', error);
    } finally {
      if (activeUserRef.current === userId) setLoading(false);
    }
  }, [clearUserState, initialized, refreshCart, refreshFavourites, refreshNotifications, refreshSettings, userId]);

  useEffect(() => {
    activeUserRef.current = userId;
    if (!initialized) return;
    if (!supabase || !userId) {
      void Promise.resolve().then(clearUserState);
      return;
    }
    const client = supabase;
    let active = true;
    let channel: ReturnType<typeof client.channel> | null = null;

    const setupChannel = async () => {
      let orderFilter: string | null = null;
      if (role === 'consumer') {
        orderFilter = `user_id=eq.${userId}`;
      } else if (role === 'driver') {
        orderFilter = `driver_id=eq.${userId}`;
      } else if (role === 'merchant') {
        const { data, error } = await client
          .from('merchants')
          .select('id')
          .eq('user_id', userId)
          .maybeSingle();
        if (error) {
          console.error('Unable to resolve merchant order updates:', error);
        } else if (data?.id) {
          orderFilter = `merchant_id=eq.${data.id}`;
        }
      }

      if (!active || activeUserRef.current !== userId) return;

      // eslint-disable-next-line react-hooks/set-state-in-effect -- Initial load synchronizes external signed-in data.
      void refresh();
      channel = client
        .channel(`feature-data:${userId}:${++channelSequence}`)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'user_settings', filter: `user_id=eq.${userId}` }, () => {
          void refreshSettings(userId).catch((error) => console.error('Unable to refresh settings:', error));
        })
        .on('postgres_changes', { event: '*', schema: 'public', table: 'favourites', filter: `user_id=eq.${userId}` }, () => {
          void refreshFavourites(userId).catch((error) => console.error('Unable to refresh favourites:', error));
        })
        .on('postgres_changes', { event: '*', schema: 'public', table: 'notifications', filter: `user_id=eq.${userId}` }, () => {
          void refreshNotifications(userId).catch((error) => console.error('Unable to refresh notifications:', error));
        })
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'support_tickets', filter: `user_id=eq.${userId}` }, () => {
          setSupportTicketsRevision((revision) => revision + 1);
        })
        .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'support_tickets', filter: `user_id=eq.${userId}` }, () => {
          setSupportTicketsRevision((revision) => revision + 1);
        })
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, () => {
          setChatRevision((revision) => revision + 1);
        })
        .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'messages' }, () => {
          setChatRevision((revision) => revision + 1);
        })
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'conversations' }, () => {
          setChatRevision((revision) => revision + 1);
        })
        .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'conversations' }, () => {
          setChatRevision((revision) => revision + 1);
        })
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'cart_items', filter: `user_id=eq.${userId}` }, () => {
          void refreshCart().catch(() => undefined);
        })
        .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'cart_items', filter: `user_id=eq.${userId}` }, () => {
          void refreshCart().catch(() => undefined);
        })
        .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'cart_items' }, () => {
          void refreshCart().catch(() => undefined);
        });

      if (orderFilter) {
        channel.on('postgres_changes', {
          event: '*',
          schema: 'public',
          table: 'orders',
          filter: orderFilter,
        }, () => {
          setOrdersRevision((revision) => revision + 1);
        });
      }
      if (role === 'driver') {
        channel.on('postgres_changes', {
          event: '*',
          schema: 'public',
          table: 'orders',
          filter: 'status=eq.ready',
        }, () => {
          setOrdersRevision((revision) => revision + 1);
        });
      }

      channel.subscribe((status, error) => {
        if (!active || activeUserRef.current !== userId) return;
        if (status === 'SUBSCRIBED') {
          setOrdersRevision((revision) => revision + 1);
          setChatRevision((revision) => revision + 1);
          setSupportTicketsRevision((revision) => revision + 1);
          void refresh();
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          console.error('Feature realtime connection failed:', error || status);
          setOrdersRevision((revision) => revision + 1);
          setChatRevision((revision) => revision + 1);
          setSupportTicketsRevision((revision) => revision + 1);
          void refresh();
        }
      });
    };

    void setupChannel();

    const appStateSubscription = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        setOrdersRevision((revision) => revision + 1);
        setChatRevision((revision) => revision + 1);
        setSupportTicketsRevision((revision) => revision + 1);
        void refresh();
      }
    });

    return () => {
      active = false;
      appStateSubscription.remove();
      if (channel) void client.removeChannel(channel);
    };
  }, [clearUserState, initialized, refresh, refreshCart, refreshFavourites, refreshNotifications, refreshSettings, role, userId]);

  const enqueueCartMutation = useCallback((operation: () => Promise<void>) => {
    const queuedOperation = cartMutationQueueRef.current.then(operation);
    cartMutationQueueRef.current = queuedOperation.catch(() => undefined);
    return queuedOperation;
  }, []);

  const runCartMutation = useCallback((
    update: (previous: CartItem[]) => CartItem[],
    mutation: () => Promise<void>,
  ) => {
    if (!userId || role !== 'consumer') {
      return Promise.reject(new Error('Consumer access is required.'));
    }

    return enqueueCartMutation(async () => {
      if (activeUserRef.current !== userId) {
        throw new Error('The active user has changed.');
      }

      const previous =
        cartOwnerRef.current === userId ? cartItemsRef.current : [];
      const optimisticItems = update(previous);
      setCartSnapshot(optimisticItems, userId);
      setCartLoadError(false);

      try {
        await mutation();
      } catch (error) {
        if (activeUserRef.current === userId) {
          try {
            const currentItems = await cartService.getCartItems();
            setCartSnapshot(currentItems, userId);
            setCartLoadError(false);
          } catch (refreshError) {
            setCartSnapshot(previous, userId);
            setCartLoadError(true);
            console.error('Unable to restore the cart after a failed update:', refreshError);
          }
        }
        throw error;
      }

      if (activeUserRef.current === userId) {
        try {
          const currentItems = await cartService.getCartItems();
          setCartSnapshot(currentItems, userId);
          setCartLoadError(false);
        } catch (error) {
          setCartLoadError(true);
          console.error('Unable to reload the cart after an update:', error);
        }
      }
    });
  }, [enqueueCartMutation, role, setCartSnapshot, userId]);

  const addCartItem = useCallback((productId: string, quantity = 1) => {
    if (
      !productId ||
      !Number.isInteger(quantity) ||
      quantity < 1 ||
      quantity > MAX_CART_QUANTITY
    ) {
      return Promise.reject(new Error('Cart quantity is outside the allowed range.'));
    }

    return runCartMutation((previous) => {
      const existing = previous.find((item) => item.commodityId === productId);
      if (existing && existing.quantity + quantity > MAX_CART_QUANTITY) {
        throw new Error('Cart quantity is outside the allowed range.');
      }
      if (existing) {
        return previous.map((item) =>
          item.commodityId === productId
            ? { ...item, quantity: item.quantity + quantity }
            : item,
        );
      }

      return [
        ...previous,
        {
          id: `pending:${productId}`,
          commodityId: productId,
          commodityName: 'Loading item',
          merchantId: '',
          merchantName: '',
          price: null,
          quantity,
          unit: '',
          category: 'product',
          image: null,
          isAvailable: true,
        },
      ];
    }, () => cartService.addToCart(productId, quantity));
  }, [runCartMutation]);

  const updateCartItemQuantity = useCallback((itemId: string, quantity: number) => {
    if (
      !Number.isInteger(quantity) ||
      quantity < 1 ||
      quantity > MAX_CART_QUANTITY
    ) {
      return Promise.reject(new Error('Cart quantity is outside the allowed range.'));
    }
    return runCartMutation(
      (previous) => previous.map((item) =>
        item.id === itemId ? { ...item, quantity } : item,
      ),
      () => cartService.updateQuantity(itemId, quantity),
    );
  }, [runCartMutation]);

  const removeCartItem = useCallback((itemId: string) => runCartMutation(
    (previous) => previous.filter((item) => item.id !== itemId),
    () => cartService.removeFromCart(itemId),
  ), [runCartMutation]);

  const clearCartItems = useCallback(() => runCartMutation(
    () => [],
    () => cartService.clearCart(),
  ), [runCartMutation]);

  const updateSettings = useCallback(async (patch: Partial<AppSettings>) => {
    if (!supabase || !userId) return;
    const previous = settings;
    const next = { ...previous, ...patch };
    setSettings(next);
    const { error } = await supabase
      .from('user_settings')
      .upsert({ user_id: userId, ...toDatabaseSettings(next) }, { onConflict: 'user_id' });
    if (error) {
      setSettings(previous);
      throw error;
    }
  }, [settings, userId]);

  const resetSettings = useCallback(async () => {
    await updateSettings(defaultSettings);
  }, [updateSettings]);

  const addFavourite = useCallback(async (itemId: string, itemType: FavouriteItem['itemType']) => {
    if (!supabase || !userId) throw new Error('Authentication required');
    const exists = favourites.some((item) => item.itemId === itemId && item.itemType === itemType);
    if (exists) return;
    const optimistic: FavouriteItem = {
      id: `pending-${itemType}-${itemId}`,
      itemId,
      itemType,
      name: itemType === 'merchant' ? 'Merchant' : 'Product',
      merchant: '',
      price: 0,
      image: require('../assets/images/generated-icon.png'),
      rating: 0,
      createdAt: new Date().toISOString(),
    };
    setFavourites((current) => [optimistic, ...current]);
    const { error } = await supabase
      .from('favourites')
      .insert({ user_id: userId, item_type: itemType, item_id: itemId });
    if (error && error.code !== '23505') {
      setFavourites((current) => current.filter((item) => item.id !== optimistic.id));
      throw error;
    }
    await refreshFavourites(userId);
  }, [favourites, refreshFavourites, userId]);

  const removeFavourite = useCallback(async (itemId: string, itemType?: FavouriteItem['itemType']) => {
    if (!supabase || !userId) throw new Error('Authentication required');
    const previous = favourites;
    setFavourites((current) => current.filter((item) =>
      item.itemId !== itemId || (itemType !== undefined && item.itemType !== itemType)
    ));
    let query = supabase.from('favourites').delete().eq('user_id', userId).eq('item_id', itemId);
    if (itemType !== undefined) query = query.eq('item_type', itemType);
    const { error } = await query;
    if (error) {
      setFavourites(previous);
      throw error;
    }
  }, [favourites, userId]);

  const markNotificationRead = useCallback(async (id: string) => {
    if (!supabase || !userId) return;
    setNotifications((current) => current.map((item) => item.id === id ? { ...item, read: true } : item));
    const { error } = await supabase
      .from('notifications')
      .update({ read: true })
      .eq('id', id)
      .eq('user_id', userId);
    if (error) {
      await refreshNotifications(userId);
      throw error;
    }
  }, [refreshNotifications, userId]);

  const markAllNotificationsRead = useCallback(async () => {
    if (!supabase || !userId) return;
    setNotifications((current) => current.map((item) => ({ ...item, read: true })));
    const { error } = await supabase
      .from('notifications')
      .update({ read: true })
      .eq('user_id', userId)
      .eq('read', false);
    if (error) {
      await refreshNotifications(userId);
      throw error;
    }
  }, [refreshNotifications, userId]);

  const deleteNotification = useCallback(async (id: string) => {
    if (!supabase || !userId) return;
    const previous = notifications;
    setNotifications((current) => current.filter((item) => item.id !== id));
    const { error } = await supabase
      .from('notifications')
      .delete()
      .eq('id', id)
      .eq('user_id', userId);
    if (error) {
      setNotifications(previous);
      throw error;
    }
  }, [notifications, userId]);

  const clearNotifications = useCallback(async () => {
    if (!supabase || !userId) return;
    const previous = notifications;
    setNotifications([]);
    const { error } = await supabase
      .from('notifications')
      .delete()
      .eq('user_id', userId);
    if (error) {
      setNotifications(previous);
      throw error;
    }
  }, [notifications, userId]);

  const value = useMemo<FeatureDataContextValue>(() => ({
    settings,
    favourites,
    notifications,
    cartItems:
      role === 'consumer' && cartOwnerId === userId ? cartItems : [],
    cartCount:
      role === 'consumer' && cartOwnerId === userId
        ? cartItems.reduce((count, item) => count + item.quantity, 0)
        : 0,
    cartLoading,
    cartLoadError,
    ordersRevision,
    chatRevision,
    supportTicketsRevision,
    unreadCount: computeUnreadCount(notifications),
    loading,
    refresh,
    refreshCart,
    addCartItem,
    updateCartItemQuantity,
    removeCartItem,
    clearCartItems,
    updateSettings,
    resetSettings,
    addFavourite,
    removeFavourite,
    markNotificationRead,
    markAllNotificationsRead,
    deleteNotification,
    clearNotifications,
  }), [
    addFavourite,
    addCartItem,
    cartItems,
    cartLoadError,
    chatRevision,
    cartLoading,
    cartOwnerId,
    clearNotifications,
    clearCartItems,
    deleteNotification,
    favourites,
    loading,
    markAllNotificationsRead,
    markNotificationRead,
    notifications,
    ordersRevision,
    refresh,
    refreshCart,
    removeFavourite,
    removeCartItem,
    role,
    resetSettings,
    settings,
    supportTicketsRevision,
    updateCartItemQuantity,
    updateSettings,
    userId,
  ]);

  return (
    <FeatureDataContext.Provider value={value}>
      {children}
    </FeatureDataContext.Provider>
  );
}

export function useFeatureData(): FeatureDataContextValue {
  const context = useContext(FeatureDataContext);
  if (!context) throw new Error('useFeatureData must be used within FeatureDataProvider');
  return context;
}
