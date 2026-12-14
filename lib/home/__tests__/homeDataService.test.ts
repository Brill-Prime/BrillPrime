import { supabase } from '../../supabase';
import { homeDataService } from '../homeDataService';

jest.mock('../../supabase', () => ({
  supabase: {
    channel: jest.fn(),
    removeChannel: jest.fn(),
  },
}));

describe('homeDataService realtime recovery', () => {
  const channel = {
    on: jest.fn(),
    subscribe: jest.fn(),
  };
  let notifyStatus: (status: string, error?: Error) => void = () => undefined;

  beforeEach(() => {
    jest.clearAllMocks();
    channel.on.mockReturnValue(channel);
    channel.subscribe.mockImplementation((callback: (status: string, error?: Error) => void) => {
      notifyStatus = callback;
      return channel;
    });
    (supabase?.channel as jest.Mock).mockReturnValue(channel);
    jest.spyOn(console, 'warn').mockImplementation(() => undefined);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('refreshes home data after a failed channel automatically rejoins', () => {
    const onChange = jest.fn();
    homeDataService.subscribeToMerchants(onChange);

    notifyStatus('SUBSCRIBED');
    expect(onChange).not.toHaveBeenCalled();

    notifyStatus('CHANNEL_ERROR', new Error('transport failure'));
    notifyStatus('TIMED_OUT', new Error('transport failure'));
    expect(console.warn).toHaveBeenCalledTimes(1);
    expect(onChange).not.toHaveBeenCalled();

    notifyStatus('SUBSCRIBED');
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(console.warn).toHaveBeenCalledTimes(1);
  });
});
