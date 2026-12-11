import React, { useCallback, useEffect, useState } from "react";
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, Alert, Dimensions, type ScaledSize } from "react-native";
import { useRouter } from "expo-router";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from '@expo/vector-icons';
import { HomeRoleGate } from "../../lib/home/HomeRoleGate";
import { useHomeAuth } from "../../lib/home/HomeAuthContext";
import { homeDataService, type MerchantHomeData } from "../../lib/home/homeDataService";

type MerchantFeature = {
  id: string;
  title: string;
  description: string;
  icon: React.ComponentProps<typeof Ionicons>['name'];
  route: string;
};

function MerchantDashboardContent() {
  const router = useRouter();
  const { profile, session, signOut } = useHomeAuth();
  const [screenData, setScreenData] = useState(Dimensions.get('window'));
  const [dashboardData, setDashboardData] = useState<MerchantHomeData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    const subscription = Dimensions.addEventListener('change', (event: { window: ScaledSize }) => {
      setScreenData(event.window);
    });

    return () => subscription?.remove();
  }, []);

  const loadDashboardData = useCallback(async () => {
    if (!profile) return;
    setIsLoading(true);
    try {
      const data = await homeDataService.getMerchantHomeData(profile.id);
      setDashboardData(data);
      setLoadError(null);
    } catch (error) {
      console.error('Error loading merchant dashboard:', error);
      setLoadError(error instanceof Error ? error.message : 'Unable to load merchant dashboard.');
    } finally {
      setIsLoading(false);
    }
  }, [profile]);

  useEffect(() => {
    void Promise.resolve().then(loadDashboardData);
  }, [loadDashboardData]);

  const merchantId = dashboardData?.merchant.id;

  useEffect(() => {
    if (!profile || !merchantId) return;
    return homeDataService.subscribeToMerchantHomeChanges(
      merchantId,
      profile.id,
      () => void loadDashboardData(),
    );
  }, [loadDashboardData, merchantId, profile]);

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

  const handleFeaturePress = (feature: MerchantFeature) => {
    switch (feature.id) {
      case 'commodities':
        router.push('/merchant/commodities');
        break;
      case 'orders':
        router.push('/merchant/order-management');
        break;
      case 'analytics':
        router.push('/merchant/analytics');
        break;
      case 'inventory':
        router.push('/merchant/inventory');
        break;
      case 'drivers':
        router.push('/merchant/driver-assignment');
        break;
      case 'communication':
        router.push('/chat');
        break;
      case 'settings':
        router.push('/settings');
        break;
      default:
        router.push(feature.route || '/profile');
    }
  };

  const features: MerchantFeature[] = [
    {
      id: "commodities",
      title: "Manage Products",
      description: "List new items",
      icon: "cube",
      route: "/merchant/commodities"
    },
    {
      id: "orders",
      title: "Manage Orders",
      description: "View customer orders",
      icon: "receipt",
      route: "/merchant/order-management"
    },
    {
      id: "analytics",
      title: "Analytics",
      description: "Sales insights",
      icon: "stats-chart",
      route: "/merchant/analytics"
    },
    {
      id: "inventory",
      title: "Inventory",
      description: "Track your stock",
      icon: "library",
      route: "/merchant/inventory"
    },
    {
      id: "drivers",
      title: "Driver Assignment",
      description: "Assign deliveries",
      icon: "car-sport",
      route: "/merchant/driver-assignment"
    },
    {
      id: "communication",
      title: "Customer Communication",
      description: "Connect with customers",
      icon: "chatbubbles",
      route: "/merchant/customer-communication"
    },
    {
      id: "settings",
      title: "Store Settings",
      description: "Manage your store",
      icon: "settings",
      route: "/merchant/store-settings"
    }
  ];

  const styles = getResponsiveStyles(screenData);

  return (
    <LinearGradient
      colors={['#0B1A51', '#1e3a8a']}
      style={styles.container}
    >
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.backButton}
          onPress={() => router.replace('/home/merchant')}
        >
          <Ionicons name="arrow-back" size={24} color="white" />
        </TouchableOpacity>
        <View style={styles.headerTextContainer}>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <Text style={styles.greeting}>Welcome, {profile?.full_name || 'Merchant'}! </Text>
            <Ionicons name="storefront" size={24} color="white" />
          </View>
          <Text style={styles.email}>{session?.user.email || ''}</Text>
        </View>
        <TouchableOpacity style={styles.signOutButton} onPress={handleSignOut}>
          <Text style={styles.signOutText}>Sign Out</Text>
        </TouchableOpacity>
      </View>

      <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
        <Text style={styles.sectionTitle}>Manage Your Business</Text>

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

        <Text style={styles.sectionTitle}>Quick Actions</Text>
        <View style={styles.servicesContainer}>
          <TouchableOpacity
            style={styles.serviceCard}
            onPress={() => router.push('/merchant/add-commodity')}
          >
            <View style={[styles.serviceIconContainer, {backgroundColor: "#4682B4"}]}>
              <Ionicons name="add-circle-outline" size={30} color="white" />
            </View>
            <Text style={styles.serviceTitle}>Add New Product</Text>
            <Text style={styles.serviceDescription}>Add products to your inventory</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.serviceCard}
            onPress={() => router.push('/merchant/order-management')}
          >
            <View style={[styles.serviceIconContainer, {backgroundColor: "#4682B4"}]}>
              <Ionicons name="receipt-outline" size={30} color="white" />
            </View>
            <Text style={styles.serviceTitle}>View Orders</Text>
            <Text style={styles.serviceDescription}>Manage customer orders</Text>
          </TouchableOpacity>
        </View>

        <Text style={styles.sectionTitle}>Quick Links</Text>
        <View style={styles.actionCardsContainer}>
          <TouchableOpacity
            style={styles.actionCard}
            onPress={() => router.push("/merchant/commodities")}
          >
            <Ionicons name="grid" size={32} color="#4682B4" />
            <Text style={styles.actionText}>Manage Commodities</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.actionCard}
            onPress={() => router.push("/merchant/order-management")}
          >
            <Ionicons name="clipboard" size={32} color="#4682B4" />
            <Text style={styles.actionText}>Order Management</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.actionCard}
            onPress={() => router.push("/merchant/inventory")}
          >
            <Ionicons name="library" size={32} color="#4682B4" />
            <Text style={styles.actionText}>Inventory</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.actionCard}
            onPress={() => router.push("/merchant/customer-communication")}
          >
            <Ionicons name="chatbubbles" size={32} color="#4682B4" />
            <Text style={styles.actionText}>Customer Communication</Text>
          </TouchableOpacity>
        </View>


        <Text style={styles.sectionTitle}>Business Overview</Text>
        {loadError && (
          <TouchableOpacity onPress={() => void loadDashboardData()} style={styles.loadError}>
            <Text style={styles.loadErrorText}>{loadError} Tap to retry.</Text>
          </TouchableOpacity>
        )}
        <View style={styles.statsContainer}>
          <View style={styles.statsRow}>
            <View style={[styles.statCard, {backgroundColor: "#0B1A51"}]}>
              <Text style={styles.statNumber}>{isLoading ? '…' : dashboardData?.totalOrders ?? '—'}</Text>
              <Text style={styles.statLabel}>Total Orders</Text>
            </View>
            <View style={[styles.statCard, {backgroundColor: "#0B1A51"}]}>
              <Text style={styles.statNumber}>
                {isLoading || !dashboardData
                  ? '—'
                  : `₦${new Intl.NumberFormat('en-NG', { maximumFractionDigits: 0 }).format(dashboardData.todaysSales)}`}
              </Text>
              <Text style={styles.statLabel}>Today&apos;s Sales</Text>
            </View>
            <View style={[styles.statCard, {backgroundColor: "#0B1A51"}]}>
              <Text style={styles.statNumber}>{isLoading ? '…' : dashboardData?.activeOrders ?? '—'}</Text>
              <Text style={styles.statLabel}>Active Orders</Text>
            </View>
          </View>
        </View>
      </ScrollView>
    </LinearGradient>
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
    actionCardsContainer: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: Math.max(12, width * 0.03),
      marginBottom: Math.max(24, height * 0.04),
      justifyContent: "center",
    },
    actionCard: {
      width: isTablet ? "47%" : "47%",
      backgroundColor: "white",
      padding: Math.max(16, width * 0.04),
      borderRadius: 25,
      alignItems: "center",
      minHeight: isTablet ? 140 : 120,
      justifyContent: "center",
      borderWidth: 2,
      borderColor: "#4682B4",
      marginBottom: Math.max(12, height * 0.02),
    },
    actionIcon: {
      width: isTablet ? 40 : 32,
      height: isTablet ? 40 : 32,
      marginBottom: Math.max(8, height * 0.015),
    },
    actionText: {
      fontSize: isTablet ? 18 : isSmallScreen ? 14 : 16,
      fontWeight: "600",
      color: "#2c3e50",
      textAlign: "center",
    },
    statsContainer: {
      marginBottom: Math.max(16, height * 0.025),
    },
    loadError: {
      backgroundColor: '#fff3f3',
      borderRadius: 12,
      padding: 12,
      marginBottom: 16,
    },
    loadErrorText: {
      color: '#b00020',
      textAlign: 'center',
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
  });
};

export default function MerchantDashboard() {
  return (
    <HomeRoleGate role="merchant">
      <MerchantDashboardContent />
    </HomeRoleGate>
  );
}