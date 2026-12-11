import { supabase } from '../../lib/supabase';
import { orderService } from '../orderService';

jest.mock('../../lib/supabase', () => ({
  supabase: {
    from: jest.fn(),
    functions: {
      invoke: jest.fn(),
    },
  },
}));

describe('OrderService server commands', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (supabase.functions.invoke as jest.Mock).mockResolvedValue({ error: null });
  });

  it('sends claims to the authenticated server command without a client-supplied driver ID', async () => {
    const result = await orderService.claimOrder('order-id');

    expect(result.success).toBe(true);
    expect(supabase.functions.invoke).toHaveBeenCalledWith('order-command', {
      body: { action: 'claim', orderId: 'order-id' },
    });
  });
});
