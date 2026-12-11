import { homeDataService } from '../lib/home/homeDataService';

jest.mock('../lib/supabase', () => ({
  supabase: {
    from: jest.fn(),
    channel: jest.fn(),
    removeChannel: jest.fn(),
  },
  isSupabaseConfigured: true,
}));

interface MockSupabaseClient {
  from: jest.Mock;
  channel: jest.Mock;
  removeChannel: jest.Mock;
}

const mockSupabase = jest.requireMock('../lib/supabase').supabase as MockSupabaseClient;

interface QueryResult {
  data?: unknown;
  count?: number | null;
  error: { message: string } | null;
}

interface QueryBuilder extends PromiseLike<QueryResult> {
  select: jest.Mock;
  eq: jest.Mock;
  in: jest.Mock;
  gte: jest.Mock;
  lte: jest.Mock;
  limit: jest.Mock;
  update: jest.Mock;
  returns: jest.Mock;
  maybeSingle: jest.Mock;
  then: PromiseLike<QueryResult>['then'];
}

function createQuery(result: QueryResult): QueryBuilder {
  let query: QueryBuilder;
  query = {
    select: jest.fn(() => query),
    eq: jest.fn(() => query),
    in: jest.fn(() => query),
    gte: jest.fn(() => query),
    lte: jest.fn(() => query),
    limit: jest.fn(() => query),
    update: jest.fn(() => query),
    returns: jest.fn(() => Promise.resolve(result)),
    maybeSingle: jest.fn(() => Promise.resolve(result)),
    then: (onfulfilled, onrejected) => Promise.resolve(result).then(onfulfilled, onrejected),
  };
  return query;
}

describe('homeDataService dashboard data', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('calculates consumer order, spend, and active-order totals from Supabase rows', async () => {
    const query = createQuery({
      data: [
        { status: 'delivered', total_amount: 250 },
        { status: 'completed', total_amount: 90 },
        { status: 'preparing', total_amount: 120 },
        { status: 'cancelled', total_amount: 5 },
      ],
      error: null,
    });
    mockSupabase.from.mockReturnValue(query);

    await expect(homeDataService.getConsumerDashboardData('consumer-id')).resolves.toEqual({
      totalOrders: 4,
      totalSpent: 340,
      activeOrders: 1,
    });
    expect(mockSupabase.from).toHaveBeenCalledWith('orders');
    expect(query.eq).toHaveBeenCalledWith('user_id', 'consumer-id');
  });

  it('returns merchant metrics from the merchant and order records', async () => {
    const merchantQuery = createQuery({
      data: {
        id: 'merchant-id',
        user_id: 'merchant-user-id',
        name: 'Market',
        business_type: null,
        address: null,
        description: null,
        latitude: null,
        longitude: null,
        rating: 0,
        is_open: true,
        status: 'active',
      },
      error: null,
    });
    const totalOrdersQuery = createQuery({ count: 8, error: null });
    const activeOrdersQuery = createQuery({ data: [{ status: 'pending' }], error: null });
    const salesQuery = createQuery({ data: [{ total_amount: 700 }, { total_amount: 300 }], error: null });
    mockSupabase.from
      .mockReturnValueOnce(merchantQuery)
      .mockReturnValueOnce(totalOrdersQuery)
      .mockReturnValueOnce(activeOrdersQuery)
      .mockReturnValueOnce(salesQuery);

    const result = await homeDataService.getMerchantHomeData('merchant-user-id');

    expect(result.totalOrders).toBe(8);
    expect(result.activeOrders).toBe(1);
    expect(result.todaysSales).toBe(1000);
    expect(totalOrdersQuery.select).toHaveBeenCalledWith('id', { count: 'exact', head: true });
    expect(totalOrdersQuery.eq).toHaveBeenCalledWith('merchant_id', 'merchant-id');
  });

  it('persists driver availability through the authenticated Supabase client', async () => {
    const query = createQuery({ data: { id: 'driver-row-id' }, error: null });
    mockSupabase.from.mockReturnValue(query);

    await expect(homeDataService.setDriverAvailability('driver-user-id', true)).resolves.toBeUndefined();

    expect(mockSupabase.from).toHaveBeenCalledWith('drivers');
    expect(query.eq).toHaveBeenCalledWith('user_id', 'driver-user-id');
    expect(query.select).toHaveBeenCalledWith('id');
  });

  it('loads nearby merchants using only columns granted to authenticated users', async () => {
    const query = createQuery({ data: [], error: null });
    mockSupabase.from.mockReturnValue(query);

    await expect(homeDataService.getNearbyMerchants(40, -73)).resolves.toEqual([]);

    expect(mockSupabase.from).toHaveBeenCalledWith('merchants');
    expect(query.select).toHaveBeenCalledWith(
      'id, user_id, name, business_type, address, description, latitude, longitude, rating, is_open, status',
    );
  });

  it('subscribes the driver dashboard to assigned-order and profile changes', () => {
    const channel = {
      on: jest.fn().mockReturnThis(),
      subscribe: jest.fn().mockReturnThis(),
    };
    const onChange = jest.fn();
    mockSupabase.channel.mockReturnValue(channel);
    mockSupabase.removeChannel.mockResolvedValue('ok');

    const unsubscribe = homeDataService.subscribeToDriverDashboardChanges('driver-user-id', onChange);

    expect(channel.on).toHaveBeenNthCalledWith(1, 'postgres_changes', {
      event: '*',
      schema: 'public',
      table: 'orders',
      filter: 'driver_id=eq.driver-user-id',
    }, onChange);
    expect(channel.on).toHaveBeenNthCalledWith(2, 'postgres_changes', {
      event: '*',
      schema: 'public',
      table: 'drivers',
      filter: 'user_id=eq.driver-user-id',
    }, onChange);

    unsubscribe();
    expect(mockSupabase.removeChannel).toHaveBeenCalledTimes(2);
  });

  it('creates a unique Realtime topic for each subscription to the same data', () => {
    const channel = {
      on: jest.fn().mockReturnThis(),
      subscribe: jest.fn().mockReturnThis(),
    };
    mockSupabase.channel.mockReturnValue(channel);
    mockSupabase.removeChannel.mockResolvedValue('ok');

    const unsubscribeFirst = homeDataService.subscribeToConsumerOrders('consumer-id', jest.fn());
    const unsubscribeSecond = homeDataService.subscribeToConsumerOrders('consumer-id', jest.fn());
    const [firstTopic, secondTopic] = mockSupabase.channel.mock.calls.map(([topic]) => topic);

    expect(firstTopic).toMatch(/^home:consumer-orders:consumer-id:/);
    expect(secondTopic).toMatch(/^home:consumer-orders:consumer-id:/);
    expect(secondTopic).not.toBe(firstTopic);

    unsubscribeFirst();
    unsubscribeSecond();
  });

  it('surfaces Supabase failures instead of returning empty dashboard metrics', async () => {
    const query = createQuery({ data: null, error: { message: 'permission denied' } });
    mockSupabase.from.mockReturnValue(query);

    await expect(homeDataService.getConsumerDashboardData('consumer-id')).rejects.toThrow('permission denied');
  });
});
