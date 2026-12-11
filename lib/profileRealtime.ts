let channelSequence = 0;

type RealtimeStatus = 'SUBSCRIBED' | 'TIMED_OUT' | 'CHANNEL_ERROR' | 'CLOSED';

interface ProfileChannel {
  on(
    event: 'postgres_changes',
    filter: {
      event: '*';
      schema: 'public';
      table: 'profiles';
      filter: string;
    },
    callback: () => void,
  ): ProfileChannel;
  subscribe(callback: (status: RealtimeStatus, error?: Error) => void): ProfileChannel;
}

interface ProfileRealtimeClient {
  channel(name: string): ProfileChannel;
  removeChannel(channel: ProfileChannel): Promise<string>;
}

export function subscribeToOwnProfile(
  client: ProfileRealtimeClient,
  userId: string,
  onChange: () => void,
): () => void {
  const channel = client
    .channel(`profile:${userId}:${++channelSequence}`)
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'profiles',
        filter: `id=eq.${userId}`,
      },
      onChange,
    )
    .subscribe((status, error) => {
      if (status === 'SUBSCRIBED') {
        onChange();
      } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
        console.error('Profile Realtime connection failed:', error || status);
      }
    });

  return () => {
    void client.removeChannel(channel).then((status) => {
      if (status === 'error') {
        console.error('Unable to remove the profile Realtime channel.');
      }
    }).catch((error: unknown) => {
      console.error('Unable to remove the profile Realtime channel:', error);
    });
  };
}
