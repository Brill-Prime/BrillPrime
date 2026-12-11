import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Linking,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import {
  supportTicketService,
  type SupportTicket,
  type SupportTicketAttachment,
  type SupportTicketCategory,
} from '../../../services/supportTicketService';
import { useAuthStatus } from '../../../features/auth/authStatus';

const categoryLabels: Record<SupportTicketCategory, string> = {
  wrong_item: 'Wrong Item Delivered',
  missing_items: 'Missing Items',
  late_delivery: 'Late Delivery',
  poor_quality: 'Poor Quality',
  damaged_package: 'Damaged Package',
  driver_behavior: 'Driver Behavior',
  payment_issue: 'Payment Issue',
  other: 'Other',
};

interface DisplayAttachment extends SupportTicketAttachment {
  signedUrl: string;
}

function formatStatus(status: SupportTicket['status']): string {
  return status.replace('_', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export default function SupportTicketDetailScreen() {
  const router = useRouter();
  const { ticketId } = useLocalSearchParams<{ ticketId: string }>();
  const { session } = useAuthStatus();
  const userId = session?.user.id ?? null;
  const [ticket, setTicket] = useState<SupportTicket | null>(null);
  const [attachments, setAttachments] = useState<DisplayAttachment[]>([]);
  const [loading, setLoading] = useState(true);
  const [hasError, setHasError] = useState(false);
  const [ticketOwnerId, setTicketOwnerId] = useState<string | null>(null);

  const loadTicket = useCallback(async () => {
    if (!ticketId || !userId) {
      setTicket(null);
      setAttachments([]);
      setTicketOwnerId(null);
      setHasError(true);
      setLoading(false);
      return;
    }

    try {
      setHasError(false);
      const currentTicket = await supportTicketService.getTicket(ticketId);
      const signedAttachments = await Promise.all(
        currentTicket.attachments.map(async (attachment) => ({
          ...attachment,
          signedUrl: await supportTicketService.getAttachmentUrl(attachment.uri),
        })),
      );
      setTicket(currentTicket);
      setAttachments(signedAttachments);
      setTicketOwnerId(userId);
    } catch (error) {
      console.error('Unable to load support ticket:', error);
      setTicket(null);
      setAttachments([]);
      setTicketOwnerId(userId);
      setHasError(true);
    } finally {
      setLoading(false);
    }
  }, [ticketId, userId]);

  useEffect(() => {
    void loadTicket();
  }, [loadTicket]);

  const openAttachment = async (attachment: DisplayAttachment) => {
    try {
      await Linking.openURL(attachment.signedUrl);
    } catch (error) {
      console.error('Unable to open support attachment:', error);
      setHasError(true);
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
          <Ionicons name="chevron-back" size={24} color="#0B1A51" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Ticket Details</Text>
        <View style={styles.placeholder} />
      </View>

      {loading || ticketOwnerId !== userId ? (
        <View style={styles.centered}>
          <ActivityIndicator size="large" color="#4682B4" />
          <Text style={styles.secondaryText}>Loading ticket...</Text>
        </View>
      ) : hasError || !ticket ? (
        <View style={styles.centered}>
          <Ionicons name="alert-circle-outline" size={48} color="#999" />
          <Text style={styles.title}>Ticket unavailable</Text>
          <Text style={styles.secondaryText}>This ticket could not be loaded. Return to My Tickets and try again.</Text>
          <TouchableOpacity style={styles.actionButton} onPress={() => router.replace('/support/tickets')}>
            <Text style={styles.actionButtonText}>My Tickets</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <ScrollView contentContainerStyle={styles.content}>
          <View style={styles.card}>
            <View style={styles.cardHeader}>
              <Text style={styles.title}>{categoryLabels[ticket.category]}</Text>
              <Text style={styles.status}>{formatStatus(ticket.status)}</Text>
            </View>
            {ticket.orderId ? (
              <Text style={styles.orderText}>Order #{ticket.orderId}</Text>
            ) : null}
            <Text style={styles.dateText}>
              Submitted {new Date(ticket.createdAt).toLocaleString()}
            </Text>
            <Text style={styles.description}>{ticket.description}</Text>
          </View>

          {attachments.length > 0 ? (
            <View style={styles.card}>
              <Text style={styles.sectionTitle}>Attachments</Text>
              {attachments.map((attachment) => (
                <TouchableOpacity
                  key={attachment.id}
                  style={styles.attachmentRow}
                  onPress={() => void openAttachment(attachment)}
                >
                  {attachment.type === 'image' ? (
                    <Image source={{ uri: attachment.signedUrl }} style={styles.attachmentImage} />
                  ) : (
                    <Ionicons name="document-text-outline" size={24} color="#4682B4" />
                  )}
                  <Text style={styles.attachmentName} numberOfLines={1}>{attachment.name}</Text>
                  <Ionicons name="open-outline" size={18} color="#999" />
                </TouchableOpacity>
              ))}
            </View>
          ) : null}

          <View style={styles.notice}>
            <Ionicons name="information-circle-outline" size={20} color="#4682B4" />
            <Text style={styles.noticeText}>Ticket status is updated by support staff.</Text>
          </View>
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f8f9fa',
  },
  header: {
    height: 92,
    paddingTop: 32,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#fff',
    borderBottomWidth: 1,
    borderBottomColor: '#eee',
  },
  backButton: {
    padding: 8,
  },
  headerTitle: {
    fontSize: 19,
    fontWeight: '600',
    color: '#0B1A51',
  },
  placeholder: {
    width: 40,
  },
  content: {
    padding: 16,
  },
  card: {
    backgroundColor: '#fff',
    padding: 18,
    borderRadius: 12,
    marginBottom: 14,
    elevation: 1,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
  },
  title: {
    flex: 1,
    fontSize: 17,
    fontWeight: '600',
    color: '#333',
  },
  status: {
    fontSize: 13,
    color: '#2f75c2',
    fontWeight: '600',
  },
  orderText: {
    color: '#4682B4',
    fontSize: 13,
    marginTop: 12,
  },
  dateText: {
    color: '#999',
    fontSize: 12,
    marginTop: 8,
  },
  description: {
    color: '#555',
    fontSize: 15,
    lineHeight: 22,
    marginTop: 18,
  },
  sectionTitle: {
    color: '#333',
    fontSize: 16,
    fontWeight: '600',
    marginBottom: 12,
  },
  attachmentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 8,
  },
  attachmentImage: {
    width: 48,
    height: 48,
    borderRadius: 6,
  },
  attachmentName: {
    flex: 1,
    color: '#555',
    fontSize: 13,
  },
  notice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 4,
  },
  noticeText: {
    flex: 1,
    color: '#777',
    fontSize: 13,
  },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 28,
  },
  secondaryText: {
    color: '#888',
    textAlign: 'center',
    lineHeight: 20,
    marginTop: 10,
  },
  actionButton: {
    backgroundColor: '#4682B4',
    borderRadius: 20,
    marginTop: 18,
    paddingHorizontal: 22,
    paddingVertical: 10,
  },
  actionButtonText: {
    color: '#fff',
    fontWeight: '600',
  },
});
