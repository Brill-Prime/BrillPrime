import type { RealtimeChannel } from '@supabase/supabase-js';
import { supabase as configuredSupabase } from '../lib/supabase';

export interface TypingIndicator {
  conversationId: string;
  isTyping: boolean;
  timestamp: string;
}

function getClient() {
  if (!configuredSupabase) {
    throw new Error('Messaging is unavailable while the app is not configured.');
  }
  return configuredSupabase;
}

class TypingIndicatorService {
  private channel: RealtimeChannel | null = null;
  private activeConversationId: string | null = null;
  private activeUserId: string | null = null;
  private typingCallbacks = new Set<(indicator: TypingIndicator) => void>();
  private typingTimeouts = new Map<string, ReturnType<typeof setTimeout>>();
  private readonly typingTimeoutMs = 3000;

  async initialize(conversationId: string): Promise<void> {
    const client = getClient();
    const { data: userData, error: userError } = await client.auth.getUser();
    if (userError) throw userError;
    if (!userData.user) throw new Error('Authentication is required.');

    if (
      this.channel &&
      this.activeConversationId === conversationId &&
      this.activeUserId === userData.user.id
    ) {
      return;
    }

    await this.cleanup();
    const { data: conversation, error: conversationError } = await client
      .from('conversations')
      .select('id')
      .eq('id', conversationId)
      .maybeSingle();
    if (conversationError) throw conversationError;
    if (!conversation) throw new Error('You cannot access this conversation.');

    const channel = client.channel(`typing:${conversationId}`, {
      config: {
        private: true,
        broadcast: { self: false },
      },
    });
    channel.on('broadcast', { event: 'typing' }, ({ payload }) => {
      if (
        payload &&
        typeof payload === 'object' &&
        'isTyping' in payload &&
        typeof payload.isTyping === 'boolean'
      ) {
        const indicator: TypingIndicator = {
          conversationId,
          isTyping: payload.isTyping,
          timestamp:
            'timestamp' in payload && typeof payload.timestamp === 'string'
              ? payload.timestamp
              : new Date().toISOString(),
        };
        this.typingCallbacks.forEach((callback) => callback(indicator));
      }
    });

    this.channel = channel;
    this.activeConversationId = conversationId;
    this.activeUserId = userData.user.id;

    try {
      await new Promise<void>((resolve, reject) => {
        let settled = false;
        channel.subscribe((status, error) => {
          if (settled) return;
          if (status === 'SUBSCRIBED') {
            settled = true;
            resolve();
          } else if (
            status === 'CHANNEL_ERROR' ||
            status === 'TIMED_OUT' ||
            status === 'CLOSED'
          ) {
            settled = true;
            reject(new Error(
              `Typing channel failed to join (${status})${error?.message ? `: ${error.message}` : ''}`,
            ));
          }
        });
      });
    } catch (error) {
      await this.cleanup();
      throw error;
    }
  }

  async sendTypingIndicator(conversationId: string, isTyping: boolean): Promise<void> {
    const client = getClient();
    const { data: userData, error } = await client.auth.getUser();
    if (error) throw error;
    if (!userData.user) throw new Error('Authentication is required.');

    if (
      !this.channel ||
      this.activeConversationId !== conversationId ||
      this.activeUserId !== userData.user.id
    ) {
      await this.initialize(conversationId);
    }

    const channel = this.channel;
    if (!channel) throw new Error('Typing channel is not available.');
    const sendStatus = await channel.send({
      type: 'broadcast',
      event: 'typing',
      payload: {
        isTyping,
        timestamp: new Date().toISOString(),
      },
    });
    if (sendStatus !== 'ok') throw new Error('Unable to send typing status.');

    if (isTyping) this.resetTypingTimeout(conversationId);
    else this.clearTypingTimeout(conversationId);
  }

  onTypingIndicator(callback: (indicator: TypingIndicator) => void): () => void {
    this.typingCallbacks.add(callback);
    return () => this.typingCallbacks.delete(callback);
  }

  private resetTypingTimeout(conversationId: string): void {
    this.clearTypingTimeout(conversationId);
    const timeout = setTimeout(() => {
      void this.sendTypingIndicator(conversationId, false).catch((error) => {
        console.error('Unable to clear typing status:', error);
      });
    }, this.typingTimeoutMs);
    this.typingTimeouts.set(conversationId, timeout);
  }

  private clearTypingTimeout(conversationId: string): void {
    const timeout = this.typingTimeouts.get(conversationId);
    if (timeout) clearTimeout(timeout);
    this.typingTimeouts.delete(conversationId);
  }

  async cleanup(): Promise<void> {
    this.typingTimeouts.forEach((timeout) => clearTimeout(timeout));
    this.typingTimeouts.clear();

    if (this.channel) {
      const channel = this.channel;
      this.channel = null;
      this.activeConversationId = null;
      this.activeUserId = null;
      await getClient().removeChannel(channel);
    }
  }
}

export const typingIndicatorService = new TypingIndicatorService();
