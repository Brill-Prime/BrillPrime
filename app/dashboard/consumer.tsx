import React, { useCallback, useEffect, useState } from "react";
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, Alert, Dimensions, type ScaledSize } from "react-native";
import { useRouter } from "expo-router";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from "@react-native-async-storage/async-storage";
import { HomeRoleGate } from "../../lib/home/HomeRoleGate";
import { useHomeAuth } from "../../lib/home/HomeAuthContext";
import { homeDataService } from "../../lib/home/homeDataService";
import { useFeatureData } from "../../contexts/FeatureDataContext";

type IoniconsName = React.ComponentProps<typeof Ionicons>['name'];
type ConsumerFeature = {
  id: string;
  title: string;
  description: string;
  icon: IoniconsName;
  route: string;
};

function ConsumerDashboardContent() {
  const router = useRouter();
  const [screenData, setScreenData] = useState(Dimensions.get('window'));
  const { profile, session, signOut } = useHomeAuth();
  const { cartCount } = useFeatureData();

  useEffect(() => {
    const subscription = Dimensions.addEventListener('change', (event: { window: ScaledSize }) => {
      setScreenData(event.window);
    });

    return () => subscription?.remove();
  }, []);

  const [userStats, setUserStats] = useState({
    totalOrders: null as number | null,
    totalSpent: null as number | null,
    activeOrders: null as number | null,
  });
  const [statsLoading, setStatsLoading] = useState(true);
  const [statsError, setStatsError] = useState<string | null>(null);

  const loadDashboardData = useCallback(async () => {
    if (!profile) return;
    setStatsLoading(true);
    try {
      const data = await homeDataService.getConsumerDashboardData(profile.id);
      setUserStats(data);
      setStatsError(null);
    } catch (error) {
      console.error("Error loading consumer dashboard:", error);
      setStatsError(error instanceof Error ? error.message : 'Failed to load dashboard data.');
    } finally {
      setStatsLoading(false);
    }
  }, [profile]);

  const handleSignOut = async () => {
    Alert.alert(
      "Sign Out",
      "Are you sure you want to sign out?",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Sign Out",
          style: "destructive",
          onPress: async () => {
            try {
              await signOut();
              router.replace("/app-entry");
            } catch (error) {
              console.error("Error signing out:", error);
              Alert.alert(
                "Sign Out Failed",
                error instanceof Error ? error.message : "Unable to sign out. Please try again."
              );
            }
          }
        }
      ]
    );
  };

  const handleFeaturePress = (feature: ConsumerFeature) => {
    switch (feature.id) {
      case 'browse':
        router.push('/commodity/commodities');
        break;
      case 'orders':
        router.push('/orders/consumer-orders');
        break;
      case 'messages':
        router.push('/chat');
        break;
      case 'favorites':
        router.push('/favorites');
        break;
      case 'cart':
        router.push('/cart');
        break;
      case 'profile':
        router.push('/profile');
        break;
      case 'support':
        router.push('/support');
        break;
      default:
        router.push(feature.route || '/profile');
    }
  };

  const features: ConsumerFeature[] = [
    { id: 'browse', title: "Browse Products", description: "Discover amazing products", icon: "bag-handle" as IoniconsName, route: "/commodity/commodities" },
    { id: 'orders', title: "My Orders", description: "Track your orders", icon: "cube" as IoniconsName, route: "/orders/consumer-orders" },
    { id: 'messages', title: "Messages", description: "Chat with merchants & drivers", icon: "chatbubbles" as IoniconsName, route: "/messages/index" },
    { id: 'favorites', title: "Favorites", description: "Your saved items", icon: "heart" as IoniconsName, route: "/favorites" },
    { id: 'support', title: "Support", description: "Get help anytime", icon: "headset" as IoniconsName, route: "/support" }
  ];

  const styles = getResponsiveStyles(screenData);

  useEffect(() => {
    const refresh = () => {
      void Promise.resolve().then(loadDashboardData);
    };
    refresh();
    if (!profile) return;
    return homeDataService.subscribeToConsumerOrders(profile.id, () => {
      refresh();
    });
  }, [loadDashboardData, profile]);

  return (
    <LinearGradient
      colors={['#0B1A51', '#1e3a8a']}
      style={styles.container}
    >
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.backButton}
          onPress={() => router.replace('/home/consumer')}
        >
          <Ionicons name="arrow-back" size={24} color="white" />
        </TouchableOpacity>
        <View style={styles.headerTextContainer}>
          <Text style={styles.greeting}>Hello, {profile?.full_name || 'Consumer'}!</Text>
          <Text style={styles.email}>{session?.user.email || ''}</Text>
        </View>
        <View style={styles.headerActions}>
          <TouchableOpacity
            style={styles.cartButton}
            onPress={() => router.push('/cart')}
          >
            <Ionicons name="cart-outline" size={24} color="white" />
            {cartCount > 0 && (
              <View style={styles.cartBadge}>
                <Text style={styles.cartBadgeText}>{cartCount}</Text>
              </View>
            )}
          </TouchableOpacity>
          <TouchableOpacity style={styles.signOutButton} onPress={handleSignOut}>
            <Text style={styles.signOutText}>Sign Out</Text>
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
        <Text style={styles.sectionTitle}>What would you like to do?</Text>

        <View style={styles.featuresGrid}>
          {features.map((feature, index) => (
            <TouchableOpacity
              key={index}
              style={styles.featureCard}
              onPress={() => handleFeaturePress(feature)}
              activeOpacity={0.8}
            >
              <View style={[styles.featureIcon, { backgroundColor: "#4682B4" }]}>
                <Ionicons name={feature.icon} size={28} color="white" />
              </View>
              <Text style={styles.featureTitle}>{feature.title}</Text>
              <Text style={styles.featureDescription}>{feature.description}</Text>
            </TouchableOpacity>
          ))}
        </View>

        <Text style={styles.sectionTitle}>Services</Text>
        <View style={styles.servicesContainer}>
          <TouchableOpacity
            style={[styles.serviceCard]}
            onPress={() => router.push('/order/fuel')}
          >
            <View style={[styles.serviceIconContainer, {backgroundColor: "#4682B4"}]}>
              <Ionicons name="water" size={30} color="white" />
            </View>
            <Text style={styles.serviceTitle}>Order Fuel</Text>
            <Text style={styles.serviceDescription}>Get fuel delivered to your location</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.serviceCard}
            onPress={() => router.push('/toll')}
          >
            <View style={[styles.serviceIconContainer, {backgroundColor: "#4682B4"}]}>
              <Ionicons name="card" size={30} color="white" />
            </View>
            <Text style={styles.serviceTitle}>Toll Payment</Text>
            <Text style={styles.serviceDescription}>Pay toll fees in advance</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.statsContainer}>
          <Text style={styles.sectionTitle}>Your Stats</Text>
          <View style={styles.statsRow}>
            <View style={[styles.statCard, {backgroundColor: "#0B1A51"}]}>
              <Text style={styles.statNumber}>{statsLoading ? '…' : userStats.totalOrders ?? '—'}</Text>
              <Text style={styles.statLabel}>Orders</Text>
            </View>
            <View style={[styles.statCard, {backgroundColor: "#0B1A51"}]}>
              <Text style={styles.statNumber}>
                {statsLoading || userStats.totalSpent === null
                  ? '—'
                  : `₦${new Intl.NumberFormat('en-NG', { maximumFractionDigits: 0 }).format(userStats.totalSpent)}`}
              </Text>
              <Text style={styles.statLabel}>Total Spent</Text>
            </View>
            <View style={[styles.statCard, {backgroundColor: "#0B1A51"}]}>
              <Text style={styles.statNumber}>{statsLoading ? '…' : userStats.activeOrders ?? '—'}</Text>
              <Text style={styles.statLabel}>Active Orders</Text>
            </View>
          </View>
          {statsError && (
            <TouchableOpacity onPress={() => void loadDashboardData()}>
              <Text style={{ color: '#b00020', textAlign: 'center', marginTop: 8 }}>
                {statsError} Tap to retry.
              </Text>
            </TouchableOpacity>
          )}
        </View>

        <View style={styles.quickActionsContainer}>
          <Text style={styles.sectionTitle}>Quick Actions</Text>
          <View style={styles.quickActionsRow}>
              <TouchableOpacity
                style={styles.quickActionCard}
                onPress={async () => {
                  // Check if there's a recent order to track
                  const lastOrderId = session?.user.id
                    ? await AsyncStorage.getItem(`lastOrderId:${session.user.id}`)
                    : null;
                  if (lastOrderId) {
                    router.push(`/orders/order-tracking?orderId=${lastOrderId}`);
                  } else {
                    router.push('/orders/consumer-orders');
                  }
                }}
              >
                <Ionicons name="receipt-outline" size={32} color="#4682B4" />
                <Text style={styles.quickActionTitle}>My Orders</Text>
                <Text style={styles.quickActionSubtitle}>View order history</Text>
              </TouchableOpacity>
          </View>
        </View>

      </ScrollView>
    </LinearGradient>
  );
}

export default function ConsumerDashboard() {
  return (
    <HomeRoleGate role="consumer">
      <ConsumerDashboardContent />
    </HomeRoleGate>
  );
}

const getResponsiveStyles = (screenData: any) => {
  const { width, height } = screenData;
  const isTablet = width >= 768;
  const isSmallScreen = width < 350;

  return StyleSheet.create({
    container: {
      flex: 1,
    },
    header: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "flex-start",
      padding: Math.max(16, width * 0.05),
      paddingTop: Math.max(50, height * 0.07),
    },
    backButton: {
      padding: Math.max(8, width * 0.02),
      marginRight: Math.max(12, width * 0.03),
    },
    headerTextContainer: {
      flex: 1,
    },
    greeting: {
      fontSize: isTablet ? 28 : isSmallScreen ? 20 : 24,
      fontWeight: "bold",
      color: "white",
    },
    email: {
      fontSize: isTablet ? 16 : isSmallScreen ? 12 : 14,
      color: "rgba(255, 255, 255, 0.8)",
      marginTop: 2,
    },
    headerActions: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: Math.max(8, width * 0.02),
    },
    cartButton: {
      position: 'relative',
      padding: Math.max(8, width * 0.02),
    },
    cartBadge: {
      position: 'absolute',
      top: 0,
      right: 0,
      backgroundColor: '#ff4444',
      borderRadius: 10,
      minWidth: 20,
      height: 20,
      justifyContent: 'center',
      alignItems: 'center',
    },
    cartBadgeText: {
      color: 'white',
      fontSize: 10,
      fontWeight: 'bold',
    },
    signOutButton: {
      backgroundColor: "rgba(255, 255, 255, 0.2)",
      paddingHorizontal: Math.max(12, width * 0.03),
      paddingVertical: Math.max(6, height * 0.01),
      borderRadius: 15,
    },
    signOutText: {
      color: "white",
      fontSize: isTablet ? 14 : isSmallScreen ? 10 : 12,
      fontWeight: "500",
    },
    content: {
      flex: 1,
      backgroundColor: "white",
      borderTopLeftRadius: 35,
      borderTopRightRadius: 35,
      paddingHorizontal: Math.max(16, width * 0.05),
      paddingTop: Math.max(24, height * 0.03),
    },
    sectionTitle: {
      fontSize: isTablet ? 24 : isSmallScreen ? 18 : 20,
      fontWeight: "bold",
      color: "#2c3e50",
      marginBottom: Math.max(16, height * 0.025),
    },
    featuresGrid: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: Math.max(12, width * 0.03),
      marginBottom: Math.max(24, height * 0.04),
    },
    featureCard: {
      width: isTablet ? "31%" : "47%",
      backgroundColor: "white",
      padding: Math.max(16, width * 0.04),
      borderRadius: 25,
      alignItems: "center",
      minHeight: isTablet ? 140 : 120,
      justifyContent: "center",
      borderWidth: 2,
      borderColor: "#4682B4",
    },
    featureIcon: {
      width: isTablet ? 60 : 50,
      height: isTablet ? 60 : 50,
      borderRadius: isTablet ? 30 : 25,
      justifyContent: "center",
      alignItems: "center",
      marginBottom: Math.max(8, height * 0.015),
    },
    featureIconImage: {
      width: isTablet ? 32 : 28,
      height: isTablet ? 32 : 28,
    },
    featureTitle: {
      fontSize: isTablet ? 18 : isSmallScreen ? 14 : 16,
      fontWeight: "600",
      color: "#2c3e50",
      marginBottom: Math.max(4, height * 0.008),
      textAlign: "center",
    },
    featureDescription: {
      fontSize: isTablet ? 14 : isSmallScreen ? 10 : 12,
      color: "#7f8c8d",
      textAlign: "center",
    },
    servicesContainer: {
      flexDirection: "row",
      justifyContent: "space-between",
      marginBottom: Math.max(24, height * 0.04),
      gap: Math.max(12, width * 0.03),
    },
    serviceCard: {
      flex: 1,
      backgroundColor: "white",
      padding: Math.max(16, width * 0.04),
      borderRadius: 25,
      alignItems: "center",
      minHeight: isTablet ? 140 : 120,
      justifyContent: "center",
      borderWidth: 2,
      borderColor: "#4682B4",
    },
    serviceIconContainer: {
      backgroundColor: "#4682B4",
      width: isTablet ? 60 : 50,
      height: isTablet ? 60 : 50,
      borderRadius: isTablet ? 30 : 25,
      justifyContent: "center",
      alignItems: "center",
      marginBottom: Math.max(8, height * 0.015),
    },
    serviceIcon: {
      width: isTablet ? 30 : 25,
      height: isTablet ? 30 : 25,
    },
    serviceTitle: {
      fontSize: isTablet ? 18 : isSmallScreen ? 14 : 16,
      fontWeight: "600",
      color: "#2c3e50",
      marginBottom: Math.max(4, height * 0.008),
      textAlign: "center",
    },
    serviceDescription: {
      fontSize: isTablet ? 14 : isSmallScreen ? 10 : 12,
      color: "#7f8c8d",
      textAlign: "center",
    },
    statsContainer: {
      marginBottom: Math.max(16, height * 0.025),
    },
    statsRow: {
      flexDirection: "row",
      gap: Math.max(8, width * 0.02),
    },
    statCard: {
      flex: 1,
      backgroundColor: "#4682B4",
      padding: Math.max(12, width * 0.03),
      borderRadius: 20,
      alignItems: "center",
      minHeight: isTablet ? 80 : 60,
      justifyContent: "center",
    },
    statNumber: {
      fontSize: isTablet ? 22 : isSmallScreen ? 16 : 18,
      fontWeight: "bold",
      color: "white",
    },
    statLabel: {
      fontSize: isTablet ? 14 : isSmallScreen ? 10 : 12,
      color: "rgba(255, 255, 255, 0.8)",
      marginTop: 2,
    },
    quickActionsContainer: {
      marginBottom: Math.max(16, height * 0.025),
    },
    quickActionsRow: {
      flexDirection: "row",
      gap: Math.max(8, width * 0.02),
    },
    quickActionCard: {
      flex: 1,
      backgroundColor: "white",
      padding: Math.max(12, width * 0.03),
      borderRadius: 20,
      alignItems: "center",
      minHeight: isTablet ? 100 : 80,
      justifyContent: "center",
      borderWidth: 1,
      borderColor: "#e0e0e0",
    },
    quickActionTitle: {
      fontSize: isTablet ? 16 : isSmallScreen ? 12 : 14,
      fontWeight: "bold",
      color: "#2c3e50",
      marginTop: 5,
    },
    quickActionSubtitle: {
      fontSize: isTablet ? 12 : isSmallScreen ? 9 : 10,
      color: "#7f8c8d",
      marginTop: 2,
    },
  });
};