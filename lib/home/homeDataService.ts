import { supabase } from '../supabase';

export interface HomeMerchant {
  id: string;
  user_id: string;
  name: string;
  business_type: string | null;
  address: string | null;
  description: string | null;
  latitude: number | null;
  longitude: number | null;
  rating: number;
  is_open: boolean;
  status: string;
}

export interface HomeOrder {
  id: string;
  order_number: string;
  user_id: string;
  merchant_id: string;
  driver_id: string | null;
  status: string;
  total_amount: number;
  delivery_fee: number;
  delivery_address: string | null;
  delivery_latitude: number | null;
  delivery_longitude: number | null;
  created_at: string;
  updated_at: string;
  delivered_at: string | null;
}

export interface HomeDriver {
  id: string;
  user_id: string;
  is_available: boolean;
  rating: number;
  total_deliveries: number;
  vehicle_type: string | null;
  vehicle_plate: string | null;
}

export interface HomeDriverLocation {
  driver_id: string;
  latitude: number;
  longitude: number;
  heading: number | null;
  speed: number | null;
  updated_at: string;
}

export interface ActiveHomeDelivery {
  order: HomeOrder;
  driverName: string;
  driverLocation: Pick<HomeDriverLocation, 'latitude' | 'longitude'> | null;
}

export interface MerchantHomeData {
  merchant: HomeMerchant;
  totalOrders: number;
  activeOrders: number;
  todaysSales: number;
}

export interface DriverHomeData {
  driver: HomeDriver;
  orders: HomeOrder[];
}

export interface ConsumerDashboardData {
  totalOrders: number;
  totalSpent: number;
  activeOrders: number;
}

export interface DriverDashboardData {
  driver: HomeDriver;
  orders: HomeOrder[];
}

function isHomeDriverLocation(value: unknown): value is HomeDriverLocation {
  if (typeof value !== 'object' || value === null) return false;
  const record = value as Record<string, unknown>;
  return typeof record.driver_id === 'string'
    && typeof record.latitude === 'number'
    && typeof record.longitude === 'number'
    && (record.heading === null || typeof record.heading === 'number')
    && (record.speed === null || typeof record.speed === 'number')
    && typeof record.updated_at === 'string';
}

function getClient() {
  if (!supabase) {
    throw new Error('Supabase is not configured. Set EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY.');
  }
  return supabase;
}

function ensureNoError(error: { message: string } | null): void {
  if (error) throw new Error(error.message);
}

let realtimeSubscriptionSequence = 0;

function subscribeToChanges(
  channelName: string,
  table: string,
  filter: string | undefined,
  onChange: () => void,
): () => void {
  const client = getClient();
  let shouldRefreshAfterReconnect = false;
  let reconnectWarningLogged = false;
  const channel = client
    .channel(`${channelName}:${Date.now()}:${++realtimeSubscriptionSequence}`)
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table,
        ...(filter ? { filter } : {}),
      },
      onChange,
    )
    .subscribe((status, error) => {
      if (status === 'SUBSCRIBED') {
        if (shouldRefreshAfterReconnect) {
          shouldRefreshAfterReconnect = false;
          reconnectWarningLogged = false;
          onChange();
        }
        return;
      }

      if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
        shouldRefreshAfterReconnect = true;
        if (!reconnectWarningLogged) {
          reconnectWarningLogged = true;
          console.warn(
            `Home Realtime connection interrupted for ${table}; waiting for automatic reconnect:`,
            error || status,
          );
        }
      }
    });

  return () => {
    void client.removeChannel(channel).then((status) => {
      if (status === 'error') console.error(`Unable to remove Home Realtime channel for ${table}.`);
    }).catch((error: unknown) => {
      console.error(`Unable to remove Home Realtime channel for ${table}:`, error);
    });
  };
}

function toLocalDayStartIso(): string {
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  return now.toISOString();
}

export const homeDataService = {
  async getConsumerDashboardData(userId: string): Promise<ConsumerDashboardData> {
    const { data: orders, error } = await getClient()
      .from('orders')
      .select('status, total_amount')
      .eq('user_id', userId)
      .returns<Pick<HomeOrder, 'status' | 'total_amount'>[]>();
    ensureNoError(error);

    const rows = orders ?? [];
    const completedStatuses = new Set(['delivered', 'completed']);
    const activeStatuses = new Set(['pending', 'accepted', 'preparing', 'ready', 'in_transit']);
    return {
      totalOrders: rows.length,
      totalSpent: rows
        .filter((order) => completedStatuses.has(order.status.toLowerCase()))
        .reduce((sum, order) => sum + Number(order.total_amount || 0), 0),
      activeOrders: rows.filter((order) => activeStatuses.has(order.status.toLowerCase())).length,
    };
  },

  async getNearbyMerchants(latitude: number, longitude: number, radiusKm = 50): Promise<HomeMerchant[]> {
    const latitudeDelta = radiusKm / 111.32;
    const longitudeDelta = radiusKm / (111.32 * Math.max(Math.cos(latitude * Math.PI / 180), 0.01));
    const { data, error } = await getClient()
      .from('merchants')
      .select('id, user_id, name, business_type, address, description, latitude, longitude, rating, is_open, status')
      .eq('status', 'active')
      .gte('latitude', latitude - latitudeDelta)
      .lte('latitude', latitude + latitudeDelta)
      .gte('longitude', longitude - longitudeDelta)
      .lte('longitude', longitude + longitudeDelta)
      .limit(200)
      .returns<HomeMerchant[]>();
    ensureNoError(error);

    return (data ?? []).filter((merchant) => {
      if (merchant.latitude === null || merchant.longitude === null) return false;
      const latDistance = (merchant.latitude - latitude) * 111.32;
      const lonDistance = (merchant.longitude - longitude) * 111.32 * Math.cos(latitude * Math.PI / 180);
      return Math.sqrt(latDistance ** 2 + lonDistance ** 2) <= radiusKm;
    });
  },

  async getConsumerActiveDelivery(userId: string): Promise<ActiveHomeDelivery | null> {
    const { data: orders, error } = await getClient()
      .from('orders')
      .select('id, order_number, user_id, merchant_id, driver_id, status, total_amount, delivery_fee, delivery_address, delivery_latitude, delivery_longitude, created_at, updated_at, delivered_at')
      .eq('user_id', userId)
      .not('driver_id', 'is', null)
      .in('status', ['accepted', 'preparing', 'ready', 'in_transit'])
      .order('created_at', { ascending: false })
      .limit(1)
      .returns<HomeOrder[]>();
    ensureNoError(error);
    const order = orders?.[0];
    if (!order?.driver_id) return null;

    const [profileResult, locationResult] = await Promise.all([
      getClient()
        .from('home_related_profiles')
        .select('full_name')
        .eq('id', order.driver_id)
        .maybeSingle(),
      getClient()
        .from('driver_locations')
        .select('driver_id, latitude, longitude, heading, speed, updated_at')
        .eq('driver_id', order.driver_id)
        .maybeSingle(),
    ]);
    ensureNoError(profileResult.error);
    ensureNoError(locationResult.error);

    return {
      order,
      driverName: profileResult.data?.full_name || 'Delivery driver',
      driverLocation: locationResult.data
        ? { latitude: locationResult.data.latitude, longitude: locationResult.data.longitude }
        : null,
    };
  },

  async getMerchantHomeData(userId: string): Promise<MerchantHomeData> {
    const { data: merchant, error: merchantError } = await getClient()
      .from('merchants')
      .select('id, user_id, name, business_type, address, description, latitude, longitude, rating, is_open, status')
      .eq('user_id', userId)
      .maybeSingle<HomeMerchant>();
    ensureNoError(merchantError);
    if (!merchant) throw new Error('Merchant profile is unavailable.');

    const activeStatuses = new Set(['pending', 'accepted', 'preparing', 'ready', 'in_transit']);
    const [totalResult, activeResult, salesResult] = await Promise.all([
      getClient()
        .from('orders')
        .select('id', { count: 'exact', head: true })
        .eq('merchant_id', merchant.id),
      getClient()
        .from('orders')
        .select('status')
        .eq('merchant_id', merchant.id)
        .in('status', [...activeStatuses])
        .returns<Pick<HomeOrder, 'status'>[]>(),
      getClient()
        .from('orders')
        .select('total_amount')
        .eq('merchant_id', merchant.id)
        .eq('status', 'delivered')
        .gte('delivered_at', toLocalDayStartIso())
        .returns<Pick<HomeOrder, 'total_amount'>[]>(),
    ]);
    ensureNoError(totalResult.error);
    ensureNoError(activeResult.error);
    ensureNoError(salesResult.error);

    const activeOrders = activeResult.data?.length ?? 0;
    const totalOrders = totalResult.count ?? 0;
    const todaysSales = (salesResult.data ?? [])
      .reduce((sum, order) => sum + Number(order.total_amount || 0), 0);

    return { merchant, totalOrders, activeOrders, todaysSales };
  },

  async getDriverHomeData(userId: string): Promise<DriverHomeData> {
    const [driverResult, assignedResult] = await Promise.all([
      getClient()
        .from('drivers')
        .select('id, user_id, is_available, rating, total_deliveries, vehicle_type, vehicle_plate')
        .eq('user_id', userId)
        .maybeSingle<HomeDriver>(),
      getClient()
        .from('orders')
        .select('id, order_number, user_id, merchant_id, driver_id, status, total_amount, delivery_fee, delivery_address, delivery_latitude, delivery_longitude, created_at, updated_at, delivered_at')
        .eq('driver_id', userId)
        .in('status', ['ready', 'in_transit'])
        .order('created_at', { ascending: false })
        .returns<HomeOrder[]>(),
    ]);
    ensureNoError(driverResult.error);
    ensureNoError(assignedResult.error);
    if (!driverResult.data) throw new Error('Driver profile is unavailable.');

    return { driver: driverResult.data, orders: assignedResult.data ?? [] };
  },

  async getDriverDashboardData(userId: string): Promise<DriverDashboardData> {
    const [driverResult, ordersResult] = await Promise.all([
      getClient()
        .from('drivers')
        .select('id, user_id, is_available, rating, total_deliveries, vehicle_type, vehicle_plate')
        .eq('user_id', userId)
        .maybeSingle<HomeDriver>(),
      getClient()
        .from('orders')
        .select('id, order_number, user_id, merchant_id, driver_id, status, total_amount, delivery_fee, delivery_address, delivery_latitude, delivery_longitude, created_at, updated_at, delivered_at')
        .eq('driver_id', userId)
        .order('created_at', { ascending: false })
        .returns<HomeOrder[]>(),
    ]);
    ensureNoError(driverResult.error);
    ensureNoError(ordersResult.error);
    if (!driverResult.data) throw new Error('Driver profile is unavailable.');

    return { driver: driverResult.data, orders: ordersResult.data ?? [] };
  },

  async getUnreadNotificationCount(userId: string): Promise<number> {
    const { count, error } = await getClient()
      .from('notifications')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', userId)
      .eq('read', false);
    ensureNoError(error);
    return count ?? 0;
  },

  async setDriverAvailability(userId: string, isAvailable: boolean): Promise<void> {
    const { data, error } = await getClient()
      .from('drivers')
      .update({ is_available: isAvailable })
      .eq('user_id', userId)
      .select('id')
      .maybeSingle();
    ensureNoError(error);
    if (!data) throw new Error('Driver profile is unavailable.');
  },

  async updateDriverLocation(userId: string, location: {
    latitude: number;
    longitude: number;
    heading?: number | null;
    speed?: number | null;
  }): Promise<void> {
    const { error } = await getClient()
      .from('driver_locations')
      .upsert({
        driver_id: userId,
        latitude: location.latitude,
        longitude: location.longitude,
        heading: location.heading ?? null,
        speed: location.speed ?? null,
        updated_at: new Date().toISOString(),
      }, { onConflict: 'driver_id' });
    ensureNoError(error);
  },

  subscribeToMerchants(onChange: () => void): () => void {
    return subscribeToChanges('home:merchants', 'merchants', 'status=eq.active', onChange);
  },

  subscribeToConsumerOrders(userId: string, onChange: () => void): () => void {
    return subscribeToChanges(`home:consumer-orders:${userId}`, 'orders', `user_id=eq.${userId}`, onChange);
  },

  subscribeToMerchantHomeChanges(merchantId: string, userId: string, onChange: () => void): () => void {
    const unsubscribeOrders = subscribeToChanges(
      `home:merchant-orders:${merchantId}`,
      'orders',
      `merchant_id=eq.${merchantId}`,
      onChange,
    );
    const unsubscribeMerchant = subscribeToChanges(
      `home:merchant-profile:${userId}`,
      'merchants',
      `user_id=eq.${userId}`,
      onChange,
    );
    return () => {
      unsubscribeOrders();
      unsubscribeMerchant();
    };
  },

  subscribeToDriverHomeChanges(userId: string, onChange: () => void): () => void {
    const unsubscribeOrders = subscribeToChanges(`home:driver-orders:${userId}`, 'orders', undefined, onChange);
    const unsubscribeDriver = subscribeToChanges(`home:driver-profile:${userId}`, 'drivers', `user_id=eq.${userId}`, onChange);
    return () => {
      unsubscribeOrders();
      unsubscribeDriver();
    };
  },

  subscribeToDriverDashboardChanges(userId: string, onChange: () => void): () => void {
    const unsubscribeOrders = subscribeToChanges(
      `dashboard:driver-orders:${userId}`,
      'orders',
      `driver_id=eq.${userId}`,
      onChange,
    );
    const unsubscribeDriver = subscribeToChanges(
      `dashboard:driver-profile:${userId}`,
      'drivers',
      `user_id=eq.${userId}`,
      onChange,
    );
    return () => {
      unsubscribeOrders();
      unsubscribeDriver();
    };
  },

  subscribeToDriverLocation(driverId: string, onChange: (location: HomeDriverLocation) => void): () => void {
    const client = getClient();
    const channel = client
      .channel(`home:driver-location:${driverId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'driver_locations', filter: `driver_id=eq.${driverId}` },
        (payload) => {
          if (isHomeDriverLocation(payload.new)) onChange(payload.new);
        },
      )
      .subscribe((status, error) => {
        if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          console.error('Home driver location subscription failed:', error || status);
        }
      });

    return () => {
      void client.removeChannel(channel).then((status) => {
        if (status === 'error') console.error('Unable to remove Home driver location channel.');
      }).catch((error: unknown) => {
        console.error('Unable to remove Home driver location channel:', error);
      });
    };
  },

  subscribeToNotifications(userId: string, onChange: () => void): () => void {
    return subscribeToChanges(`home:notifications:${userId}`, 'notifications', `user_id=eq.${userId}`, onChange);
  },
};
