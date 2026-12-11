jest.mock('../../lib/supabase', () => ({
  supabase: {
    auth: { getSession: jest.fn() },
    from: jest.fn(),
  },
}));

jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn().mockResolvedValue('merchant'),
}));

import { supabase } from '../../lib/supabase';
import { notificationService } from '../notificationService';

describe('NotificationService endpoint mapping', () => {
  const query = {
    select: jest.fn(),
    eq: jest.fn(),
    then: (resolve: (value: { count: number; error: null }) => unknown) =>
      Promise.resolve({ count: 3, error: null }).then(resolve),
  };

  beforeEach(() => {
    jest.clearAllMocks();
    (supabase.auth.getSession as jest.Mock).mockResolvedValue({
      data: { session: { user: { id: 'user-1' } } },
    });
    (supabase.from as jest.Mock).mockReturnValue(query);
    query.select.mockReturnValue(query);
    query.eq.mockReturnValue(query);
  });

  it('counts unread notifications for the signed-in user and selected role', async () => {
    const result = await notificationService.getUnreadCount('merchant');

    expect(supabase.from).toHaveBeenCalledWith('notifications');
    expect(query.select).toHaveBeenCalledWith('id', { count: 'exact', head: true });
    expect(query.eq).toHaveBeenNthCalledWith(1, 'user_id', 'user-1');
    expect(query.eq).toHaveBeenNthCalledWith(2, 'read', false);
    expect(query.eq).toHaveBeenNthCalledWith(3, 'role', 'merchant');
    expect(result).toEqual({ success: true, data: { count: 3 } });
  });
});
