import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Alert,
  Dimensions,
  ActivityIndicator,
  type ScaledSize,
} from 'react-native';
import { useRouter, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useFeatureData } from '../../contexts/FeatureDataContext';
import { MAX_CART_QUANTITY } from '../../services/cartService';
import { FormErrorBoundary } from '../../components/FormErrorBoundary';
import ErrorBoundary from '../../components/ErrorBoundary';

export default function CartScreen() {
  const router = useRouter();
  const {
    cartItems,
    cartLoading,
    cartLoadError,
    refreshCart,
    updateCartItemQuantity,
    removeCartItem,
    clearCartItems,
  } = useFeatureData();
  const [screenDimensions, setScreenDimensions] = useState(Dimensions.get('window'));
  const unavailableNoticeShown = useRef(false);
  const previousCartCatalog = useRef(
    new Map<string, { price: number | null; isAvailable: boolean }>(),
  );

  useEffect(() => {
    const subscription = Dimensions.addEventListener('change', ({ window }: { window: ScaledSize }) => {
      setScreenDimensions(window);
    });

    return () => {
      subscription?.remove();
    };
  }, []);

  useFocusEffect(
    useCallback(() => {
      void refreshCart().catch(() => undefined);
    }, [refreshCart])
  );

  useEffect(() => {
    if (cartLoading) return;

    const previousCatalog = previousCartCatalog.current;
    let pricesChanged = false;
    let becameUnavailable = false;
    const nextCatalog = new Map<string, { price: number | null; isAvailable: boolean }>();

    for (const item of cartItems) {
      const previous = previousCatalog.get(item.commodityId);
      if (previous?.price !== null && previous?.price !== undefined &&
        item.price !== null && previous.price !== item.price) {
        pricesChanged = true;
      }
      if (
        (previous?.isAvailable === true && !item.isAvailable) ||
        (!previous && !item.isAvailable)
      ) {
        becameUnavailable = true;
      }
      nextCatalog.set(item.commodityId, {
        price: item.price,
        isAvailable: item.isAvailable,
      });
    }

    previousCartCatalog.current = nextCatalog;
    if (pricesChanged) {
      Alert.alert('Price updated', 'Cart prices and total were updated from the catalog.');
    }
    if (becameUnavailable && !unavailableNoticeShown.current) {
      Alert.alert(
        'Unavailable items',
        'Some items in your cart are no longer available.',
      );
      unavailableNoticeShown.current = true;
    } else if (!becameUnavailable) {
      unavailableNoticeShown.current = false;
    }
  }, [cartItems, cartLoading]);

  useEffect(() => {
    if (!cartLoadError) return;
    Alert.alert('Error', 'Your cart could not be refreshed. Please try again.');
  }, [cartLoadError]);

  const removeItem = (itemId: string) => {
    Alert.alert(
      'Remove Item',
      'Are you sure you want to remove this item from your cart?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: () => {
            void removeCartItem(itemId).catch(() => {
              Alert.alert('Error', 'Failed to remove item from cart. Please try again.');
            });
          }
        }
      ]
    );
  };

  const updateQuantity = (itemId: string, newQuantity: number) => {
    if (newQuantity <= 0) {
      removeItem(itemId);
      return;
    }

    if (newQuantity > MAX_CART_QUANTITY) return;
    void updateCartItemQuantity(itemId, newQuantity).catch(() => {
      Alert.alert('Error', 'Failed to update item quantity. Please try again.');
    });
  };

  const getTotalAmount = () => {
    return cartItems.reduce(
      (amount, item) =>
        item.isAvailable && item.price !== null
          ? amount + item.price * item.quantity
          : amount,
      0,
    );
  };

  const getItemIcon = (category: string): keyof typeof Ionicons.glyphMap => {
    switch (category) {
      case 'fuel': return 'water';
      case 'food': return 'restaurant';
      case 'groceries': return 'cart';
      default: return 'cube';
    }
  };

  const handleSelectPaymentMethod = () => {
    Alert.alert('Payment method unavailable', 'Payment methods are not connected yet.');
  };

  const handleMakePayment = () => {
    if (cartItems.length === 0) {
      Alert.alert('Empty Cart', 'Please add items to your cart before making payment');
      return;
    }

    Alert.alert('Checkout unavailable', 'Checkout is not connected yet. Your cart is saved.');
  };

  const clearCart = async () => {
    try {
      await clearCartItems();
    } catch {
      Alert.alert('Error', 'Failed to clear cart. Please try again.');
    }
  };

  const responsiveStyles = getResponsiveStyles(screenDimensions);

  if (cartLoading) {
    return (
      <View style={[responsiveStyles.container, styles.centered]}>
        <ActivityIndicator size="large" color="#4682B4" />
      </View>
    );
  }

  return (
    <ErrorBoundary>
      <FormErrorBoundary fallbackMessage="Failed to load cart. Please try again.">
        <View style={responsiveStyles.container}>
          {/* Header */}
          <View style={responsiveStyles.header}>
            <TouchableOpacity onPress={() => router.back()} style={responsiveStyles.backButton}>
              <Ionicons name="chevron-back" size={24} color="white" />
            </TouchableOpacity>
            <Text style={responsiveStyles.headerTitle}>Cart</Text>
            <TouchableOpacity onPress={clearCart} style={responsiveStyles.clearButton}>
              <Text style={responsiveStyles.clearButtonText}>Clear</Text>
            </TouchableOpacity>
          </View>

          <ScrollView style={responsiveStyles.content} showsVerticalScrollIndicator={false}>
            <View style={{ paddingHorizontal: Math.max(20, screenDimensions.width * 0.05) }}>
              {cartItems.length === 0 ? (
                <View style={responsiveStyles.emptyCart}>
                  <Ionicons name="cart-outline" size={80} color="#ccc" />
                  <Text style={responsiveStyles.emptyTitle}>Your cart is empty</Text>
                  <Text style={responsiveStyles.emptyDescription}>Add items to your cart to get started</Text>
                  <TouchableOpacity
                    style={responsiveStyles.shopNowButton}
                    onPress={() => router.push('/commodity/commodities')}
                  >
                    <Text style={responsiveStyles.shopNowText}>Shop Now</Text>
                  </TouchableOpacity>
                </View>
              ) : (
                cartItems.map((item) => (
                  <View key={item.id} style={responsiveStyles.cartItem}>
                    <View style={responsiveStyles.cartLeft}>
                      <View style={responsiveStyles.cartIcon}>
                        <Ionicons name={getItemIcon(item.category)} size={24} color="#4682B4" />
                      </View>

                      <View style={responsiveStyles.cartInfo}>
                        <Text style={responsiveStyles.itemName}>{item.commodityName}</Text>
                        <View style={responsiveStyles.quantityControls}>
                          <TouchableOpacity
                            style={responsiveStyles.quantityButton}
                            onPress={() => updateQuantity(item.id, item.quantity - 1)}
                          >
                            <Text style={responsiveStyles.quantityButtonText}>-</Text>
                          </TouchableOpacity>

                          <View style={responsiveStyles.quantityDisplay}>
                            <Text style={responsiveStyles.quantityText}>{item.quantity}</Text>
                          </View>

                          <TouchableOpacity
                            style={responsiveStyles.quantityButton}
                            onPress={() => updateQuantity(item.id, item.quantity + 1)}
                            disabled={item.quantity >= MAX_CART_QUANTITY}
                          >
                            <Text style={responsiveStyles.quantityButtonText}>+</Text>
                          </TouchableOpacity>
                        </View>
                      </View>
                    </View>

                    <View style={responsiveStyles.cartRight}>
                      <Text style={responsiveStyles.itemPrice}>
                        {item.isAvailable && item.price !== null
                          ? `₦${(item.price * item.quantity).toLocaleString()}.00`
                          : 'Unavailable'}
                      </Text>
                      <TouchableOpacity
                        style={responsiveStyles.deleteButton}
                        onPress={() => removeItem(item.id)}
                      >
                        <Ionicons name="trash" size={22} color="#ff6b6b" />
                      </TouchableOpacity>
                    </View>
                  </View>
                ))
              )}
            </View>
          </ScrollView>

          {/* Footer */}
          {cartItems.length > 0 && (
            <View style={responsiveStyles.footer}>
              {/* Purchase Summary */}
              <View style={[responsiveStyles.summary, { paddingHorizontal: Math.max(20, screenDimensions.width * 0.05) }]}>
                <Text style={responsiveStyles.summaryTitle}>Purchase Summary</Text>
                <View style={responsiveStyles.summaryRow}>
                  <Text style={responsiveStyles.summaryLabel}>Total</Text>
                  <Text style={responsiveStyles.summaryAmount}>₦{getTotalAmount().toLocaleString()}.00</Text>
                </View>
              </View>

              {/* Payment Method Selection */}
              <TouchableOpacity
                style={[responsiveStyles.paymentSelect, { paddingHorizontal: Math.max(15, screenDimensions.width * 0.04) }]}
                onPress={handleSelectPaymentMethod}
              >
                <Text style={responsiveStyles.paymentSelectText}>Select a Payment Method…</Text>
              </TouchableOpacity>

              {/* Make Payment Button */}
              <TouchableOpacity style={[responsiveStyles.paymentButton, { marginHorizontal: Math.max(20, screenDimensions.width * 0.05) }]} onPress={handleMakePayment}>
                <Text style={responsiveStyles.paymentButtonText}>Make Payment</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>
      </FormErrorBoundary>
    </ErrorBoundary>
  );
}

const getResponsiveStyles = (screenDimensions: { width: number; height: number }) => {
  const { width, height } = screenDimensions;
  const isTablet = width >= 768;
  const isSmallScreen = width < 350;

  return StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: '#f8f9fa',
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingTop: Math.max(50, height * 0.07),
      paddingBottom: 15,
      paddingHorizontal: Math.max(20, width * 0.05),
    },
    backButton: {
      padding: 8,
    },
    headerTitle: {
      fontSize: isTablet ? 24 : isSmallScreen ? 18 : 22,
      fontWeight: 'bold',
      color: 'white',
      flex: 1,
      textAlign: 'center',
      fontFamily: 'Montserrat-Bold',
    },
    clearButton: {
      padding: 8,
    },
    clearButtonText: {
      color: 'white',
      fontSize: isTablet ? 18 : 16,
      fontWeight: '600',
      fontFamily: 'Montserrat-SemiBold',
    },
    emptyCart: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      paddingVertical: 60,
    },
    emptyTitle: {
      fontSize: isTablet ? 22 : isSmallScreen ? 18 : 20,
      fontWeight: '600',
      color: '#0B1A51',
      marginTop: 20,
      fontFamily: 'Montserrat-SemiBold',
    },
    emptyDescription: {
      fontSize: isTablet ? 16 : isSmallScreen ? 12 : 14,
      color: '#666',
      marginTop: 8,
      textAlign: 'center',
      fontFamily: 'Montserrat-Regular',
    },
    shopNowButton: {
      backgroundColor: '#0B1A51',
      paddingHorizontal: Math.max(32, width * 0.08),
      paddingVertical: Math.max(12, height * 0.015),
      borderRadius: 25,
      marginTop: 24,
      boxShadow: '0px 4px 8px rgba(11, 26, 81, 0.3)',
    },
    shopNowText: {
      color: 'white',
      fontSize: isTablet ? 18 : isSmallScreen ? 14 : 16,
      fontWeight: '600',
      fontFamily: 'Montserrat-SemiBold',
    },
    content: {
      flex: 1,
    },
    cartItem: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      borderWidth: 1,
      borderColor: '#4682B4',
      borderRadius: 15,
      padding: Math.max(15, width * 0.04),
      marginBottom: 15,
      backgroundColor: '#fff',
      boxShadow: '0px 2px 4px rgba(0, 0, 0, 0.1)',
    },
    cartLeft: {
      flexDirection: 'row',
      alignItems: 'center',
      flex: 1,
    },
    cartIcon: {
      width: isTablet ? 50 : 45,
      height: isTablet ? 50 : 45,
      backgroundColor: '#f0f7ff',
      borderRadius: 12,
      justifyContent: 'center',
      alignItems: 'center',
      marginRight: 12,
    },
    cartIconText: {
      fontSize: isTablet ? 24 : 20,
    },
    cartInfo: {
      flex: 1,
    },
    itemName: {
      fontSize: isTablet ? 18 : isSmallScreen ? 14 : 16,
      fontWeight: '600',
      color: '#0B1A51',
      marginBottom: 6,
      fontFamily: 'Montserrat-SemiBold',
    },
    quantityControls: {
      flexDirection: 'row',
      alignItems: 'center',
    },
    quantityButton: {
      backgroundColor: 'transparent',
      padding: 2,
      paddingHorizontal: 6,
    },
    quantityButtonText: {
      fontSize: isTablet ? 20 : 18,
      color: '#4682B4',
      fontWeight: 'bold',
    },
    quantityDisplay: {
      backgroundColor: '#f0f7ff',
      paddingVertical: 4,
      paddingHorizontal: 10,
      borderRadius: 8,
      marginHorizontal: 5,
      borderWidth: 1,
      borderColor: '#4682B4',
    },
    quantityText: {
      fontSize: isTablet ? 16 : 14,
      color: '#0B1A51',
      fontWeight: '600',
      fontFamily: 'Montserrat-SemiBold',
    },
    cartRight: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
    },
    itemPrice: {
      fontSize: isTablet ? 17 : isSmallScreen ? 13 : 15,
      fontWeight: '600',
      color: '#0B1A51',
      fontFamily: 'Montserrat-SemiBold',
    },
    deleteButton: {
      padding: 5,
    },
    deleteIcon: {
      fontSize: isTablet ? 20 : 18,
    },
    summary: {
      backgroundColor: '#4682B4',
      borderRadius: 15,
      padding: Math.max(20, width * 0.05),
      marginVertical: 20,
      boxShadow: '0px 4px 8px rgba(0, 0, 0, 0.2)',
    },
    summaryTitle: {
      fontSize: isTablet ? 18 : isSmallScreen ? 14 : 16,
      fontWeight: '600',
      color: '#fff',
      marginBottom: 10,
      fontFamily: 'Montserrat-SemiBold',
    },
    summaryRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
    },
    summaryLabel: {
      fontSize: isTablet ? 16 : isSmallScreen ? 13 : 15,
      color: '#fff',
      fontFamily: 'Montserrat-Regular',
    },
    summaryAmount: {
      fontSize: isTablet ? 16 : isSmallScreen ? 13 : 15,
      fontWeight: '600',
      color: '#fff',
      fontFamily: 'Montserrat-SemiBold',
    },
    paymentSelect: {
      borderWidth: 1,
      borderColor: '#4682B4',
      borderRadius: 15,
      padding: 15,
      marginBottom: 20,
      backgroundColor: '#fff',
    },
    paymentSelectText: {
      fontSize: isTablet ? 16 : isSmallScreen ? 13 : 15,
      color: '#999',
      fontFamily: 'Montserrat-Regular',
    },
    paymentButton: {
      backgroundColor: '#0B1A51',
      borderRadius: 25,
      paddingVertical: Math.max(15, height * 0.02),
      alignItems: 'center',
      marginBottom: 20,
      boxShadow: '0px 4px 8px rgba(11, 26, 81, 0.3)',
    },
    paymentButtonText: {
      color: '#fff',
      fontSize: isTablet ? 18 : isSmallScreen ? 14 : 16,
      fontWeight: '600',
      fontFamily: 'Montserrat-SemiBold',
    },
    footer: {
      paddingTop: 10,
      backgroundColor: '#fff',
      borderTopWidth: 1,
      borderTopColor: '#e9ecef',
    },
  });
};

const styles = StyleSheet.create({
  centered: {
    justifyContent: 'center',
    alignItems: 'center',
  },
});