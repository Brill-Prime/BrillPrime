import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Alert,
  TextInput,
  Dimensions,
  ScaledSize,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import ErrorBoundary from '../../components/ErrorBoundary';
import { useFeatureData } from '../../contexts/FeatureDataContext';
import { useAuthStatus } from '../../features/auth/authStatus';
import { orderService } from '../../services/orderService';

interface Address {
  id: string;
  label: string;
  address: string;
  isDefault: boolean;
}

export default function CheckoutScreen() {
  const router = useRouter();
  const { deliveryNotes: deliveryNotesParam } = useLocalSearchParams<{
    deliveryNotes?: string | string[];
  }>();
  const { session } = useAuthStatus();
  const userId = session?.user.id ?? null;
  const { cartItems, cartLoading, cartLoadError, refreshCart } = useFeatureData();
  const [selectedAddress, setSelectedAddress] = useState<Address | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<'card' | 'bank' | 'cash'>('cash');
  const [deliveryNotes, setDeliveryNotes] = useState(
    () => typeof deliveryNotesParam === 'string' ? deliveryNotesParam : '',
  );
  const [loading, setLoading] = useState(false);
  const [screenDimensions, setScreenDimensions] = useState(Dimensions.get('window'));
  const submittingRef = useRef(false);

  const deliveryFee = 500;
  const serviceFee = 200;

  const loadCheckoutData = useCallback(async () => {
    if (!userId) {
      setSelectedAddress(null);
      return;
    }

    try {
      const [savedAddress, savedAddressesData] = await AsyncStorage.multiGet([
        `userAddress:${userId}`,
        `savedAddresses:${userId}`,
      ]);
      const savedAddresses = savedAddressesData[1]
        ? JSON.parse(savedAddressesData[1]) as Address[]
        : [];
      const defaultAddress = savedAddresses.find(address => address.isDefault) || savedAddresses[0];

      if (defaultAddress?.address) {
        setSelectedAddress({ ...defaultAddress, isDefault: true });
      } else if (savedAddress[1]) {
        setSelectedAddress({
          id: '',
          label: 'Current Location',
          address: savedAddress[1],
          isDefault: true,
        });
      } else {
        setSelectedAddress(null);
      }
    } catch (error) {
      console.error('Error loading checkout data:', error);
      setSelectedAddress(null);
    }
  }, [userId]);

  useEffect(() => {
    void loadCheckoutData();

    const subscription = Dimensions.addEventListener('change', ({ window }: { window: ScaledSize }) => {
      setScreenDimensions(window);
    });

    return () => subscription?.remove();
  }, [loadCheckoutData]);

  const getSubtotal = () => {
    return cartItems.reduce(
      (total, item) => total + (item.isAvailable && item.price !== null ? item.price * item.quantity : 0),
      0,
    );
  };

  const getTotal = () => {
    return getSubtotal() + deliveryFee + serviceFee;
  };

  const handlePlaceOrder = async () => {
    if (!userId) {
      Alert.alert('Sign In Required', 'Please sign in again before checking out.');
      return;
    }

    if (!selectedAddress) {
      Alert.alert('Address Required', 'Please select a delivery address');
      return;
    }

    if (cartLoadError) {
      Alert.alert('Cart Unavailable', 'Your cart could not be refreshed. Please check your connection and try again.');
      return;
    }

    if (cartLoading || cartItems.length === 0) {
      Alert.alert('Empty Cart', 'No items to checkout');
      return;
    }

    if (cartItems.some(item => !item.isAvailable || item.price === null)) {
      Alert.alert('Items Unavailable', 'One or more items are unavailable. Refresh your cart and try again.');
      return;
    }

    if (paymentMethod !== 'cash') {
      Alert.alert(
        'Payment Unavailable',
        'Card and bank transfer payments are not available yet. Please choose cash on delivery.'
      );
      return;
    }

    if (submittingRef.current) return;
    submittingRef.current = true;
    setLoading(true);

    try {
      const keyStorage = `pendingCheckoutKey:${userId}`;
      const savedIdempotencyKey = await AsyncStorage.getItem(keyStorage);
      const idempotencyKey = savedIdempotencyKey ?? orderService.newIdempotencyKey();
      await AsyncStorage.setItem(keyStorage, idempotencyKey);

      const result = await orderService.createOrdersFromCart({
        idempotencyKey,
        deliveryAddress: selectedAddress.address,
        notes: deliveryNotes,
      });

      if (!result.success || !result.data) {
        Alert.alert('Checkout Failed', result.error || 'Something went wrong. Please try again.');
        return;
      }

      const firstOrder = result.data.orders[0];
      try {
        await AsyncStorage.multiSet([
          [`lastOrderId:${userId}`, firstOrder.id],
          [`lastOrderNumber:${userId}`, firstOrder.order_number],
        ]);
        await AsyncStorage.removeItem(keyStorage);
      } catch (storageError) {
        console.error('Unable to update local checkout history:', storageError);
      }
      void refreshCart().catch(() => undefined);

      Alert.alert(
        'Order Placed',
        result.data.orders.length === 1
          ? `Order ${firstOrder.order_number} was created. Payment is due on delivery. You will be notified when a driver is assigned.`
          : `${result.data.orders.length} orders were created. Payment is due on delivery. You will be notified when a driver is assigned.`,
        [
          { text: 'Track Order', onPress: () => router.replace(`/orders/order-tracking?orderId=${firstOrder.id}`) },
          { text: 'View Orders', onPress: () => router.replace('/orders/consumer-orders') }
        ]
      );
    } catch (error) {
      console.error('Error completing checkout:', error);
      Alert.alert('Checkout Failed', 'Something went wrong. Please try again.');
    } finally {
      submittingRef.current = false;
      setLoading(false);
    }
  };

  const responsivePadding = Math.max(20, screenDimensions.width * 0.05);

  return (
    <ErrorBoundary>
      <View style={styles.container}>
        {/* Header */}
        <View style={[styles.header, { paddingHorizontal: responsivePadding }]}>
          <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
            <Ionicons name="chevron-back" size={24} color="#1b1b1b" />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Checkout</Text>
          <View style={styles.placeholder} />
        </View>

        <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
          {/* Delivery Address */}
          <View style={[styles.section, { marginHorizontal: responsivePadding }]}>
            <Text style={styles.sectionTitle}>Delivery Address</Text>
            <TouchableOpacity style={styles.addressCard}>
              <Ionicons name="location-outline" size={24} color="#2f75c2" />
              <View style={styles.addressInfo}>
                <Text style={styles.addressLabel}>
                  {selectedAddress?.label || 'Select Address'}
                </Text>
                <Text style={styles.addressText}>
                  {selectedAddress?.address || 'No address selected'}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={20} color="#666" />
            </TouchableOpacity>
          </View>

          {/* Order Items */}
          <View style={[styles.section, { marginHorizontal: responsivePadding }]}>
            <Text style={styles.sectionTitle}>Order Items ({cartItems.length})</Text>
            {cartItems.map((item, index) => (
              <View key={item.id} style={styles.orderItem}>
                <View style={styles.itemInfo}>
                  <Text style={styles.itemName}>{item.commodityName}</Text>
                  <Text style={styles.merchantName}>{item.merchantName}</Text>
                  <Text style={styles.itemQuantity}>Qty: {item.quantity}</Text>
                </View>
                <Text style={styles.itemPrice}>
                  {item.isAvailable && item.price !== null
                    ? `₦${(item.price * item.quantity).toLocaleString('en-NG')}`
                    : 'Unavailable'}
                </Text>
              </View>
            ))}
          </View>

          {/* Payment Method */}
          <View style={[styles.section, { marginHorizontal: responsivePadding }]}>
            <Text style={styles.sectionTitle}>Payment Method</Text>

            <TouchableOpacity
              style={[styles.paymentOption, paymentMethod === 'card' && styles.selectedPayment]}
              onPress={() => setPaymentMethod('card')}
            >
              <Ionicons name="card-outline" size={24} color="#2f75c2" />
              <Text style={styles.paymentText}>Credit/Debit Card</Text>
              {paymentMethod === 'card' && <Ionicons name="checkmark-circle" size={20} color="#2f75c2" />}
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.paymentOption, paymentMethod === 'bank' && styles.selectedPayment]}
              onPress={() => setPaymentMethod('bank')}
            >
              <Ionicons name="business-outline" size={24} color="#2f75c2" />
              <Text style={styles.paymentText}>Bank Transfer</Text>
              {paymentMethod === 'bank' && <Ionicons name="checkmark-circle" size={20} color="#2f75c2" />}
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.paymentOption, paymentMethod === 'cash' && styles.selectedPayment]}
              onPress={() => setPaymentMethod('cash')}
            >
              <Ionicons name="cash-outline" size={24} color="#2f75c2" />
              <Text style={styles.paymentText}>Cash on Delivery</Text>
              {paymentMethod === 'cash' && <Ionicons name="checkmark-circle" size={20} color="#2f75c2" />}
            </TouchableOpacity>
          </View>

          {/* Delivery Notes */}
          <View style={[styles.section, { marginHorizontal: responsivePadding }]}>
            <Text style={styles.sectionTitle}>Delivery Notes (Optional)</Text>
            <TextInput
              style={styles.notesInput}
              placeholder="Add any special instructions for delivery..."
              value={deliveryNotes}
              onChangeText={setDeliveryNotes}
              multiline
              numberOfLines={3}
            />
          </View>

          {/* Order Summary */}
          <View style={[styles.summaryCard, { marginHorizontal: responsivePadding }]}>
            <Text style={styles.summaryTitle}>Order Summary</Text>

            <View style={styles.summaryRow}>
              <Text style={styles.summaryLabel}>Subtotal</Text>
              <Text style={styles.summaryValue}>₦{getSubtotal().toLocaleString('en-NG')}</Text>
            </View>

            <View style={styles.summaryRow}>
              <Text style={styles.summaryLabel}>Delivery Fee</Text>
              <Text style={styles.summaryValue}>₦{deliveryFee.toLocaleString('en-NG')}</Text>
            </View>

            <View style={styles.summaryRow}>
              <Text style={styles.summaryLabel}>Service Fee</Text>
              <Text style={styles.summaryValue}>₦{serviceFee.toLocaleString('en-NG')}</Text>
            </View>

            <View style={[styles.summaryRow, styles.totalRow]}>
              <Text style={styles.totalLabel}>Total</Text>
              <Text style={styles.totalValue}>₦{getTotal().toLocaleString('en-NG')}</Text>
            </View>
          </View>
        </ScrollView>

        {/* Place Order Button */}
        <View style={[styles.footer, { paddingHorizontal: responsivePadding }]}>
          <TouchableOpacity
            style={[styles.placeOrderButton, loading && styles.disabledButton]}
            onPress={handlePlaceOrder}
            disabled={loading || cartLoading}
          >
            {loading ? (
              <Text style={styles.placeOrderText}>Processing...</Text>
            ) : (
              <>
                <Text style={styles.placeOrderText}>Place Order</Text>
                <Text style={styles.orderTotal}>₦{getTotal().toLocaleString('en-NG')}</Text>
              </>
            )}
          </TouchableOpacity>
        </View>
      </View>
    </ErrorBoundary>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f5f5f5',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 60,
    paddingBottom: 15,
    backgroundColor: '#f5f5f5',
  },
  backButton: {
    padding: 8,
  },
  headerTitle: {
    fontSize: 22,
    fontWeight: 'bold',
    color: '#1b1b1b',
    flex: 1,
    textAlign: 'center',
  },
  placeholder: {
    width: 40,
  },
  content: {
    flex: 1,
  },
  section: {
    marginBottom: 25,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#1b1b1b',
    marginBottom: 15,
  },
  addressCard: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 15,
    flexDirection: 'row',
    alignItems: 'center',
    boxShadow: '0px 2px 4px rgba(0, 0, 0, 0.1)',
    elevation: 3,
  },
  addressInfo: {
    flex: 1,
    marginLeft: 15,
  },
  addressLabel: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#1b1b1b',
    marginBottom: 4,
  },
  addressText: {
    fontSize: 14,
    color: '#666',
  },
  orderItem: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 15,
    marginBottom: 10,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    boxShadow: '0px 1px 3px rgba(0, 0, 0, 0.05)',
    elevation: 2,
  },
  itemInfo: {
    flex: 1,
  },
  itemName: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#1b1b1b',
    marginBottom: 2,
  },
  merchantName: {
    fontSize: 14,
    color: '#666',
    marginBottom: 2,
  },
  itemQuantity: {
    fontSize: 12,
    color: '#2f75c2',
  },
  itemPrice: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#1b1b1b',
  },
  paymentOption: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 15,
    marginBottom: 10,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: 'transparent',
    boxShadow: '0px 1px 3px rgba(0, 0, 0, 0.05)',
    elevation: 2,
  },
  selectedPayment: {
    borderColor: '#2f75c2',
    backgroundColor: '#f8f9ff',
  },
  paymentText: {
    fontSize: 16,
    color: '#1b1b1b',
    marginLeft: 15,
    flex: 1,
  },
  notesInput: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 15,
    fontSize: 16,
    textAlignVertical: 'top',
    borderWidth: 1,
    borderColor: '#ddd',
  },
  summaryCard: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 20,
    marginBottom: 20,
    boxShadow: '0px 2px 4px rgba(0, 0, 0, 0.1)',
    elevation: 3,
  },
  summaryTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#1b1b1b',
    marginBottom: 15,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  summaryLabel: {
    fontSize: 16,
    color: '#666',
  },
  summaryValue: {
    fontSize: 16,
    color: '#1b1b1b',
  },
  totalRow: {
    borderTopWidth: 1,
    borderTopColor: '#eee',
    paddingTop: 10,
    marginTop: 5,
  },
  totalLabel: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#1b1b1b',
  },
  totalValue: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#2f75c2',
  },
  footer: {
    backgroundColor: '#fff',
    paddingVertical: 20,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    boxShadow: '0px -2px 4px rgba(0, 0, 0, 0.1)',
    elevation: 5,
  },
  placeOrderButton: {
    backgroundColor: '#2f75c2',
    borderRadius: 25,
    paddingVertical: 15,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 25,
  },
  disabledButton: {
    backgroundColor: '#bdc3c7',
  },
  placeOrderText: {
    color: '#fff',
    fontSize: 18,
    fontWeight: 'bold',
  },
  orderTotal: {
    color: '#fff',
    fontSize: 16,
    fontWeight: 'bold',
  },
});