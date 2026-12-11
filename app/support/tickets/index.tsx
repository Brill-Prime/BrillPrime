import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  RefreshControl,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import {
  supportTicketService,
  type SupportTicket,
  type SupportTicketCategory,
} from '../../../services/supportTicketService';
import { useFeatureData } from '../../../contexts/FeatureDataContext';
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

function formatStatus(status: SupportTicket['status']): string {
  return status.replace('_', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export default function SupportTicketsScreen() {
  const router = useRouter();
  const { supportTicketsRevision } = useFeatureData();
  const { session } = useAuthStatus();
  const userId = session?.user.id ?? null;
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [hasError, setHasError] = useState(false);
  const [ticketsOwnerId, setTicketsOwnerId] = useState<string | null>(null);

  const loadTickets = useCallback(async () => {
    if (!userId) {
      setTickets([]);
      setTicketsOwnerId(null);
      setLoading(false);
      return;
    }

    try {
      setHasError(false);
      setTickets(await supportTicketService.getTickets());
      setTicketsOwnerId(userId);
    } catch (error) {
      console.error('Unable to load support tickets:', error);
      setTickets([]);
      setTicketsOwnerId(userId);
      setHasError(true);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [userId]);

  useEffect(() => {
    void loadTickets();
  }, [loadTickets, supportTicketsRevision, userId]);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    void loadTickets();
  }, [loadTickets]);

  const renderTicket = ({ item }: { item: SupportTicket }) => (
    <TouchableOpacity
      style={styles.ticketCard}
      activeOpacity={0.75}
      onPress={() => router.push({
        pathname: '/support/tickets/[ticketId]',
        params: { ticketId: item.id },
      })}
    >
      <View style={styles.ticketHeader}>
        <Text style={styles.ticketCategory}>{categoryLabels[item.category]}</Text>
        <View style={styles.statusBadge}>
          <Text style={styles.statusText}>{formatStatus(item.status)}</Text>
        </View>
      </View>
      <Text style={styles.ticketDescription} numberOfLines={2}>
        {item.description}
      </Text>
      <View style={styles.ticketFooter}>
        <Text style={styles.ticketDate}>
          {new Date(item.createdAt).toLocaleDateString()}
        </Text>
        {item.orderId ? (
          <Text style={styles.orderLabel}>Order #{item.orderId.slice(0, 8)}</Text>
        ) : null}
        <Ionicons name="chevron-forward" size={18} color="#999" />
      </View>
    </TouchableOpacity>
  );

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
          <Ionicons name="chevron-back" size={24} color="#0B1A51" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>My Tickets</Text>
        <TouchableOpacity
          onPress={() => router.push('/support/tickets/new')}
          style={styles.newButton}
          accessibilityLabel="Create a support ticket"
        >
          <Ionicons name="add" size={26} color="#4682B4" />
        </TouchableOpacity>
      </View>

      {loading || ticketsOwnerId !== userId ? (
        <View style={styles.centered}>
          <ActivityIndicator size="large" color="#4682B4" />
          <Text style={styles.messageText}>Loading tickets...</Text>
        </View>
      ) : hasError ? (
        <View style={styles.centered}>
          <Ionicons name="cloud-offline-outline" size={48} color="#999" />
          <Text style={styles.emptyTitle}>Tickets unavailable</Text>
          <Text style={styles.messageText}>Pull down to try again.</Text>
          <TouchableOpacity style={styles.retryButton} onPress={onRefresh}>
            <Text style={styles.retryText}>Try Again</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <FlatList
          data={tickets}
          keyExtractor={(ticket) => ticket.id}
          renderItem={renderTicket}
          contentContainerStyle={tickets.length === 0 ? styles.emptyList : styles.list}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#4682B4" />
          }
          ListEmptyComponent={(
            <View style={styles.centered}>
              <Ionicons name="help-buoy-outline" size={52} color="#ccc" />
              <Text style={styles.emptyTitle}>No tickets yet</Text>
              <Text style={styles.messageText}>Create a ticket and we will keep its status here.</Text>
              <TouchableOpacity
                style={styles.retryButton}
                onPress={() => router.push('/support/tickets/new')}
              >
                <Text style={styles.retryText}>Create Ticket</Text>
              </TouchableOpacity>
            </View>
          )}
        />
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
  newButton: {
    padding: 8,
  },
  list: {
    padding: 16,
  },
  emptyList: {
    flexGrow: 1,
    justifyContent: 'center',
  },
  ticketCard: {
    backgroundColor: '#fff',
    padding: 16,
    borderRadius: 12,
    marginBottom: 12,
    elevation: 1,
  },
  ticketHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  ticketCategory: {
    flex: 1,
    fontSize: 15,
    fontWeight: '600',
    color: '#333',
  },
  statusBadge: {
    borderRadius: 14,
    backgroundColor: '#e8f4ff',
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  statusText: {
    color: '#2f75c2',
    fontSize: 12,
    fontWeight: '600',
    textTransform: 'capitalize',
  },
  ticketDescription: {
    color: '#666',
    fontSize: 14,
    lineHeight: 20,
    marginTop: 10,
  },
  ticketFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 12,
  },
  ticketDate: {
    color: '#999',
    fontSize: 12,
    flex: 1,
  },
  orderLabel: {
    color: '#4682B4',
    fontSize: 12,
  },
  centered: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: 28,
    flex: 1,
  },
  emptyTitle: {
    color: '#444',
    fontWeight: '600',
    fontSize: 17,
    marginTop: 14,
  },
  messageText: {
    color: '#888',
    textAlign: 'center',
    fontSize: 14,
    marginTop: 8,
    lineHeight: 20,
  },
  retryButton: {
    marginTop: 18,
    backgroundColor: '#4682B4',
    borderRadius: 20,
    paddingHorizontal: 22,
    paddingVertical: 10,
  },
  retryText: {
    color: '#fff',
    fontWeight: '600',
  },
});
