import type { Attachment } from '../components/AttachmentUploader';
import { supabase as configuredSupabase } from '../lib/supabase';

const allowedAttachmentTypes: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'application/pdf': 'pdf',
};

export interface ChatMessage {
  id: string;
  conversationId: string;
  senderId: string;
  senderName: string;
  senderRole: 'consumer' | 'merchant' | 'driver';
  message: string;
  messageType: 'text' | 'image' | 'location' | 'system';
  timestamp: string;
  read: boolean;
  attachments?: Array<{
    id: string;
    uri: string;
    name?: string;
    type?: 'image' | 'document';
  }>;
}

export interface Conversation {
  id: string;
  orderId: string;
  participants: Array<{
    userId: string;
    name: string;
    role: 'consumer' | 'merchant' | 'driver';
    online: boolean;
  }>;
  lastMessage?: ChatMessage;
  unreadCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface CallSession {
  id: string;
  conversationId: string;
  initiatorId: string;
  participantId: string;
  status: 'initiated' | 'ringing' | 'active' | 'ended' | 'missed';
  startTime: string;
  endTime?: string;
  duration?: number;
}

interface ApiResponse<T = unknown> {
  success: boolean;
  data?: T;
  error?: string;
}

interface ChatParticipantRow {
  conversation_id: string;
  user_id: string;
  full_name: string | null;
  role: string | null;
}

interface ConversationRow {
  id: string;
  order_id: string;
  consumer_id: string;
  merchant_id: string;
  driver_id: string | null;
  last_message: string | null;
  last_message_at: string | null;
  last_message_sender_id: string | null;
  created_at: string;
  updated_at: string;
}

interface MessageRow {
  id: string;
  conversation_id: string;
  sender_id: string;
  message: string;
  message_type: string;
  read: boolean;
  created_at: string;
  attachments: unknown;
}

function getClient() {
  if (!configuredSupabase) {
    throw new Error('Messaging is unavailable while the app is not configured.');
  }
  return configuredSupabase;
}

function isChatRole(value: string | null): value is ChatMessage['senderRole'] {
  return value === 'consumer' || value === 'merchant' || value === 'driver';
}

function mapMessageType(value: string): ChatMessage['messageType'] {
  return value === 'image' || value === 'location' || value === 'system' ? value : 'text';
}

async function getCurrentUserId(): Promise<string> {
  const { data, error } = await getClient().auth.getUser();
  if (error) throw error;
  if (!data.user) throw new Error('Authentication is required.');
  return data.user.id;
}

async function getParticipants(conversationIds: string[]): Promise<ChatParticipantRow[]> {
  if (conversationIds.length === 0) return [];
  const { data, error } = await getClient().rpc('get_chat_participants', {
    p_conversation_ids: conversationIds,
  });
  if (error) throw error;
  return (data ?? []) as ChatParticipantRow[];
}

function mapConversation(
  row: ConversationRow,
  userId: string,
  participants: ChatParticipantRow[],
  unreadCount: number,
): Conversation {
  const rows = participants.filter((participant) => participant.conversation_id === row.id);
  const participantList = rows.flatMap((participant) => {
    if (!isChatRole(participant.role)) return [];
    return [{
      userId: participant.user_id,
      name: participant.user_id === userId ? 'You' : participant.full_name || 'Unknown',
      role: participant.role,
      online: false,
    }];
  });
  const lastSender = rows.find((participant) => participant.user_id === row.last_message_sender_id);
  const lastSenderRoleValue = lastSender?.role ?? null;
  const lastSenderRole: ChatMessage['senderRole'] = isChatRole(lastSenderRoleValue)
    ? lastSenderRoleValue
    : 'consumer';

  return {
    id: row.id,
    orderId: row.order_id,
    participants: participantList,
    lastMessage: row.last_message && row.last_message_at
      ? {
          id: '',
          conversationId: row.id,
          senderId: row.last_message_sender_id || '',
          senderName: lastSender?.user_id === userId ? 'You' : lastSender?.full_name || 'Unknown',
          senderRole: lastSenderRole,
          message: row.last_message,
          messageType: 'text',
          timestamp: row.last_message_at,
          read: false,
        }
      : undefined,
    unreadCount,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

async function resolveAttachmentUrls(
  value: unknown,
  conversationId: string,
): Promise<ChatMessage['attachments']> {
  if (value == null) return undefined;
  let parsed: unknown = value;
  if (typeof value === 'string') {
    try {
      parsed = JSON.parse(value) as unknown;
    } catch {
      throw new Error('Message attachment metadata is invalid.');
    }
  }
  if (!Array.isArray(parsed) || parsed.length > 3) {
    throw new Error('Message attachment metadata is invalid.');
  }

  return Promise.all(parsed.map(async (attachment: unknown) => {
    if (
      !attachment ||
      typeof attachment !== 'object' ||
      Array.isArray(attachment) ||
      !('id' in attachment) ||
      !('uri' in attachment) ||
      typeof attachment.id !== 'string' ||
      typeof attachment.uri !== 'string'
    ) {
      throw new Error('Message attachment metadata is invalid.');
    }

    const metadata = attachment as Record<string, unknown>;
    const path = attachment.uri;
    const prefix = `chat-attachments/${conversationId}/`;
    if (!path.startsWith(prefix)) {
      throw new Error('Attachment does not belong to this conversation');
    }

    const { data, error } = await getClient().storage
      .from('attachments')
      .createSignedUrl(path, 3600);
    if (error) throw error;
    if (!data.signedUrl) throw new Error('Unable to open the private attachment.');

    return {
      id: attachment.id,
      uri: data.signedUrl,
      ...(typeof metadata.name === 'string' ? { name: metadata.name } : {}),
      ...(metadata.type === 'image' || metadata.type === 'document'
        ? { type: metadata.type }
        : {}),
    };
  }));
}

async function removeUploadedAttachments(paths: string[]): Promise<void> {
  if (paths.length === 0) return;
  const { error } = await getClient().storage.from('attachments').remove(paths);
  if (error) console.error('Unable to remove unlinked chat attachments:', error);
}

class CommunicationService {
  async getConversations(): Promise<ApiResponse<Conversation[]>> {
    try {
      const client = getClient();
      const userId = await getCurrentUserId();
      const { data, error } = await client
        .from('conversations')
        .select('id, order_id, consumer_id, merchant_id, driver_id, last_message, last_message_at, last_message_sender_id, created_at, updated_at')
        .order('last_message_at', { ascending: false });
      if (error) throw error;

      const conversations = (data ?? []) as ConversationRow[];
      if (conversations.length === 0) return { success: true, data: [] };

      const ids = conversations.map((conversation) => conversation.id);
      const [participants, unreadResult] = await Promise.all([
        getParticipants(ids),
        client
          .from('messages')
          .select('conversation_id')
          .in('conversation_id', ids)
          .eq('read', false)
          .neq('sender_id', userId),
      ]);
      if (unreadResult.error) throw unreadResult.error;

      const unreadCounts = new Map<string, number>();
      for (const message of unreadResult.data ?? []) {
        unreadCounts.set(
          message.conversation_id,
          (unreadCounts.get(message.conversation_id) ?? 0) + 1,
        );
      }

      return {
        success: true,
        data: conversations.map((conversation) =>
          mapConversation(
            conversation,
            userId,
            participants,
            unreadCounts.get(conversation.id) ?? 0,
          ),
        ),
      };
    } catch (error) {
      console.error('Unable to load conversations:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unable to load conversations.',
      };
    }
  }

  async getConversation(conversationId: string): Promise<ApiResponse<Conversation>> {
    const result = await this.getConversations();
    if (!result.success) {
      return { success: false, error: result.error || 'Unable to load conversation.' };
    }
    const conversation = result.data?.find((item) => item.id === conversationId);
    return conversation
      ? { success: true, data: conversation }
      : { success: false, error: 'Conversation not found.' };
  }

  async getOrCreateConversation(orderId: string): Promise<ApiResponse<Conversation>> {
    try {
      const { data: conversationId, error } = await getClient().rpc(
        'get_or_create_order_conversation',
        { p_order_id: orderId },
      );
      if (error) throw error;
      if (typeof conversationId !== 'string') {
        throw new Error('Unable to open the order conversation.');
      }

      return this.getConversation(conversationId);
    } catch (error) {
      console.error('Unable to open order conversation:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unable to open the order conversation.',
      };
    }
  }

  async getMessages(
    conversationId: string,
    limit = 50,
    offset = 0,
  ): Promise<ApiResponse<ChatMessage[]>> {
    try {
      if (
        !Number.isInteger(limit) ||
        limit < 1 ||
        limit > 100 ||
        !Number.isInteger(offset) ||
        offset < 0
      ) {
        throw new Error('Invalid message page.');
      }

      const client = getClient();
      const userId = await getCurrentUserId();
      const { data, error } = await client
        .from('messages')
        .select('id, conversation_id, sender_id, message, message_type, read, created_at, attachments')
        .eq('conversation_id', conversationId)
        .order('created_at', { ascending: true })
        .range(offset, offset + limit - 1);
      if (error) throw error;

      const messages = (data ?? []) as MessageRow[];
      const participants = await getParticipants([conversationId]);
      const profiles = new Map(
        participants
          .filter((participant) => isChatRole(participant.role))
          .map((participant) => [participant.user_id, participant]),
      );
      const formattedMessages = await Promise.all(messages.map(async (message) => {
        const sender = profiles.get(message.sender_id);
        const senderRoleValue = sender?.role ?? null;
        const senderRole: ChatMessage['senderRole'] = isChatRole(senderRoleValue)
          ? senderRoleValue
          : 'consumer';
        return {
          id: message.id,
          conversationId: message.conversation_id,
          senderId: message.sender_id,
          senderName: message.sender_id === userId ? 'You' : sender?.full_name || 'Unknown',
          senderRole,
          message: message.message,
          messageType: mapMessageType(message.message_type),
          timestamp: message.created_at,
          read: message.read,
          attachments: await resolveAttachmentUrls(message.attachments, message.conversation_id),
        };
      }));

      return { success: true, data: formattedMessages };
    } catch (error) {
      console.error('Unable to load messages:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unable to load messages.',
      };
    }
  }

  async sendMessage(
    conversationId: string,
    message: string,
    messageType: 'text' | 'image' | 'location' = 'text',
    attachments: Attachment[] = [],
  ): Promise<ApiResponse<ChatMessage>> {
    const uploadedPaths: string[] = [];
    try {
      const client = getClient();
      const senderId = await getCurrentUserId();
      const text = message.trim() || (attachments.length > 0 ? 'Attachment' : '');
      if (!text || text.length > 500 || attachments.length > 3) {
        throw new Error('Message text or attachment count is invalid.');
      }

      const participants = await getParticipants([conversationId]);
      const sender = participants.find((participant) => participant.user_id === senderId);
      if (!sender || !isChatRole(sender.role)) {
        throw new Error('You cannot message this conversation.');
      }
      const senderRole: ChatMessage['senderRole'] = sender.role;

      const storedAttachments: NonNullable<ChatMessage['attachments']> = [];
      for (const [index, attachment] of attachments.entries()) {
        const prefix = `chat-attachments/${conversationId}/`;
        if (attachment.uri.startsWith(prefix)) {
          storedAttachments.push({
            id: attachment.id,
            uri: attachment.uri,
            name: attachment.name,
            type: attachment.type,
          });
          continue;
        }

        const response = await fetch(attachment.uri);
        if (!response.ok) throw new Error('Unable to read the selected attachment.');
        const file = await response.blob();
        const mimeType = allowedAttachmentTypes[file.type]
          ? file.type
          : attachment.mimeType || file.type;
        const extension = allowedAttachmentTypes[mimeType];
        if (!extension) {
          throw new Error('Attachments must be JPEG, PNG, WebP, or PDF files.');
        }
        if (!file.size || file.size > 5 * 1024 * 1024) {
          throw new Error('Attachments must be smaller than 5 MB.');
        }

        const objectName = `${Date.now().toString(36)}-${index}-${Math.random()
          .toString(36)
          .slice(2, 10)}.${extension}`;
        const path = `${prefix}${senderId}/${objectName}`;
        const { error } = await client.storage
          .from('attachments')
          .upload(path, file, { contentType: mimeType, upsert: false });
        if (error) throw error;
        uploadedPaths.push(path);
        storedAttachments.push({
          id: attachment.id,
          uri: path,
          name: attachment.name,
          type: attachment.type,
        });
      }

      const resolvedAttachments = await resolveAttachmentUrls(
        storedAttachments,
        conversationId,
      );
      const { data, error } = await client
        .from('messages')
        .insert({
          conversation_id: conversationId,
          sender_id: senderId,
          message: text,
          message_type: messageType === 'image' && storedAttachments.length > 0
            ? 'image'
            : messageType,
          attachments: storedAttachments.length > 0 ? storedAttachments : null,
        })
        .select('id, conversation_id, sender_id, message, message_type, read, created_at, attachments')
        .single();
      if (error) throw error;

      const inserted = data as MessageRow;
      return {
        success: true,
        data: {
          id: inserted.id,
          conversationId: inserted.conversation_id,
          senderId,
          senderName: senderId === sender.user_id ? 'You' : sender.full_name || 'Unknown',
          senderRole,
          message: inserted.message,
          messageType: mapMessageType(inserted.message_type),
          timestamp: inserted.created_at,
          read: inserted.read,
          attachments: resolvedAttachments,
        },
      };
    } catch (error) {
      await removeUploadedAttachments(uploadedPaths);
      console.error('Unable to send message:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unable to send message.',
      };
    }
  }

  async markMessagesAsRead(conversationId: string): Promise<ApiResponse<{ message: string }>> {
    try {
      const client = getClient();
      const userId = await getCurrentUserId();
      const { error } = await client
        .from('messages')
        .update({ read: true })
        .eq('conversation_id', conversationId)
        .neq('sender_id', userId)
        .eq('read', false);
      if (error) throw error;
      return { success: true, data: { message: 'Messages marked as read.' } };
    } catch (error) {
      console.error('Unable to mark messages as read:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unable to mark messages as read.',
      };
    }
  }

  async initiateCall(_conversationId: string, _participantId: string): Promise<ApiResponse<CallSession>> {
    return { success: false, error: 'Call functionality is not implemented.' };
  }

  async answerCall(_callId: string): Promise<ApiResponse<CallSession>> {
    return { success: false, error: 'Call functionality is not implemented.' };
  }

  async endCall(_callId: string): Promise<ApiResponse<{ message: string }>> {
    return { success: false, error: 'Call functionality is not implemented.' };
  }

  async getCallHistory(): Promise<ApiResponse<CallSession[]>> {
    return { success: false, error: 'Call functionality is not implemented.' };
  }

  async getMessageTemplates(): Promise<ApiResponse<never[]>> {
    return { success: false, error: 'Message templates are not implemented.' };
  }

  async saveMessageTemplate(_template: unknown): Promise<ApiResponse<never>> {
    return { success: false, error: 'Message templates are not implemented.' };
  }

  async sendBroadcastMessage(_message: unknown): Promise<ApiResponse<{ message: string }>> {
    return { success: false, error: 'Broadcast messaging is not implemented.' };
  }
}

export const communicationService = new CommunicationService();
