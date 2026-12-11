import type { Attachment } from '../components/AttachmentUploader';
import { supabase } from '../lib/supabase';

export type SupportTicketCategory =
  | 'wrong_item'
  | 'missing_items'
  | 'late_delivery'
  | 'poor_quality'
  | 'damaged_package'
  | 'driver_behavior'
  | 'payment_issue'
  | 'other';

export type SupportTicketStatus = 'open' | 'in_progress' | 'resolved' | 'closed';

export interface SupportTicketAttachment {
  id: string;
  uri: string;
  name: string;
  type: 'image' | 'document';
}

export interface SupportTicket {
  id: string;
  orderId: string | null;
  category: SupportTicketCategory;
  description: string;
  status: SupportTicketStatus;
  attachments: SupportTicketAttachment[];
  createdAt: string;
  updatedAt: string;
}

interface SupportTicketRow {
  id: string;
  order_id: string | null;
  category: SupportTicketCategory;
  description: string;
  status: SupportTicketStatus;
  attachments: SupportTicketAttachment[] | null;
  created_at: string;
  updated_at: string;
}

const attachmentBucket = 'attachments';
const allowedAttachmentTypes: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'application/pdf': 'pdf',
};

function getClient() {
  if (!supabase) {
    throw new Error('Support is unavailable while the app is not configured.');
  }
  return supabase;
}

async function getCurrentUserId(): Promise<string> {
  const client = getClient();
  const { data, error } = await client.auth.getUser();
  if (error) throw error;
  if (!data.user) throw new Error('Authentication is required.');
  return data.user.id;
}

function mapTicket(row: SupportTicketRow): SupportTicket {
  return {
    id: row.id,
    orderId: row.order_id,
    category: row.category,
    description: row.description,
    status: row.status,
    attachments: row.attachments ?? [],
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

async function uploadAttachments(
  userId: string,
  attachments: Attachment[],
  uploaded: SupportTicketAttachment[],
): Promise<void> {
  const client = getClient();

  for (const [index, attachment] of attachments.entries()) {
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
    const path = `support-ticket-attachments/${userId}/${objectName}`;
    const { error } = await client.storage
      .from(attachmentBucket)
      .upload(path, file, { contentType: mimeType, upsert: false });
    if (error) throw error;

    uploaded.push({
      id: objectName,
      uri: path,
      name: attachment.name,
      type: attachment.type,
    });
  }
}

async function removeUploadedAttachments(paths: string[]): Promise<void> {
  if (paths.length === 0) return;
  const { error } = await getClient().storage.from(attachmentBucket).remove(paths);
  if (error) {
    console.error('Unable to remove unlinked support attachments:', error);
  }
}

export const supportTicketService = {
  async createTicket(input: {
    orderId: string | null;
    category: SupportTicketCategory;
    description: string;
    attachments: Attachment[];
  }): Promise<SupportTicket> {
    const client = getClient();
    const userId = await getCurrentUserId();
    const uploaded: SupportTicketAttachment[] = [];

    try {
      await uploadAttachments(userId, input.attachments, uploaded);
      const { data, error } = await client
        .from('support_tickets')
        .insert({
          user_id: userId,
          order_id: input.orderId,
          category: input.category,
          description: input.description.trim(),
          attachments: uploaded,
        })
        .select('id, order_id, category, description, status, attachments, created_at, updated_at')
        .single();

      if (error) throw error;
      return mapTicket(data as SupportTicketRow);
    } catch (error) {
      await removeUploadedAttachments(uploaded.map((attachment) => attachment.uri));
      throw error;
    }
  },

  async getTickets(): Promise<SupportTicket[]> {
    const client = getClient();
    const userId = await getCurrentUserId();
    const { data, error } = await client
      .from('support_tickets')
      .select('id, order_id, category, description, status, attachments, created_at, updated_at')
      .eq('user_id', userId)
      .order('created_at', { ascending: false });

    if (error) throw error;
    return (data ?? []).map((row) => mapTicket(row as SupportTicketRow));
  },

  async getTicket(ticketId: string): Promise<SupportTicket> {
    const client = getClient();
    const userId = await getCurrentUserId();
    const { data, error } = await client
      .from('support_tickets')
      .select('id, order_id, category, description, status, attachments, created_at, updated_at')
      .eq('id', ticketId)
      .eq('user_id', userId)
      .single();

    if (error) throw error;
    return mapTicket(data as SupportTicketRow);
  },

  async getAttachmentUrl(path: string): Promise<string> {
    const userId = await getCurrentUserId();
    const expectedPrefix = `support-ticket-attachments/${userId}/`;
    if (!path.startsWith(expectedPrefix)) {
      throw new Error('Support attachment does not belong to the current user.');
    }

    const { data, error } = await getClient().storage
      .from(attachmentBucket)
      .createSignedUrl(path, 3600);
    if (error) throw error;
    if (!data.signedUrl) throw new Error('Unable to open the support attachment.');
    return data.signedUrl;
  },
};
