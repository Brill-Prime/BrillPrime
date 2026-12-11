import { subscribeToOwnProfile } from '../lib/profileRealtime';

describe('profile Realtime subscription', () => {
  it('filters to the current user, refreshes after subscribe and changes, and removes its channel', async () => {
    let eventHandler: (() => void) | undefined;
    let statusHandler:
      | ((status: 'SUBSCRIBED' | 'TIMED_OUT' | 'CHANNEL_ERROR' | 'CLOSED') => void)
      | undefined;

    const channel = {
      on: jest.fn((_event, _filter, callback) => {
        eventHandler = callback;
        return channel;
      }),
      subscribe: jest.fn((callback) => {
        statusHandler = callback;
        return channel;
      }),
    };
    const client = {
      channel: jest.fn().mockReturnValue(channel),
      removeChannel: jest.fn().mockResolvedValue('ok'),
    };
    const onChange = jest.fn();

    const unsubscribe = subscribeToOwnProfile(client, 'user-123', onChange);

    expect(client.channel).toHaveBeenCalledWith(expect.stringMatching(/^profile:user-123:/));
    expect(channel.on).toHaveBeenCalledWith(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'profiles',
        filter: 'id=eq.user-123',
      },
      expect.any(Function),
    );

    statusHandler?.('SUBSCRIBED');
    eventHandler?.();
    expect(onChange).toHaveBeenCalledTimes(2);

    unsubscribe();
    expect(client.removeChannel).toHaveBeenCalledWith(channel);
  });
});
