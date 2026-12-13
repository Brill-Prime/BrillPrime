let channelSequence = 0;

type RealtimeStatus = 'SUBSCRIBED' | 'TIMED_OUT' | 'CHANNEL_ERROR' | 'CLOSED';

interface KycSubmissionChannel {
  on(
    event: 'postgres_changes',
    filter: {
      event: '*';
      schema: 'public';
      table: 'kyc_submissions';
      filter: string;
    },
    callback: () => void,
  ): KycSubmissionChannel;
  subscribe(callback: (status: RealtimeStatus, error?: Error) => void): KycSubmissionChannel;
}

interface KycRealtimeClient {
  channel(name: string): KycSubmissionChannel;
  removeChannel(channel: KycSubmissionChannel): Promise<string>;
}

export function subscribeToOwnKycSubmission(
  client: KycRealtimeClient,
  userId: string,
  onChange: () => void,
): () => void {
  const channel = client
    .channel(`kyc-submission:${userId}:${++channelSequence}`)
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'kyc_submissions',
        filter: `user_id=eq.${userId}`,
      },
      onChange,
    )
    .subscribe((status, error) => {
      if (status === 'SUBSCRIBED') {
        onChange();
      } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
        console.warn('KYC realtime status unavailable.');
      }
    });

  return () => {
    void client.removeChannel(channel).catch(() => undefined);
  };
}
