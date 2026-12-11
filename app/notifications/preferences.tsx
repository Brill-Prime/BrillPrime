
import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Switch,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useFeatureData, type AppSettings } from '../../contexts/FeatureDataContext';

function CategoryPreference({
  title,
  category,
  icon,
  value,
  onToggle,
}: {
  title: string;
  category: keyof AppSettings['notificationCategories'];
  icon: string;
  value: boolean;
  onToggle: (value: boolean) => void;
}) {
  return (
    <View style={styles.categoryCard}>
      <View style={styles.categoryHeader}>
        <Ionicons name={icon as any} size={24} color="#4682B4" />
        <Text style={styles.categoryTitle}>{title}</Text>
      </View>
      {(['Push', 'Email', 'In-App'] as const).map((channel) => (
        <View key={channel} style={styles.channelRow}>
          <Text style={styles.channelLabel}>{channel}</Text>
          <Switch
            value={value}
            onValueChange={onToggle}
            trackColor={{ false: '#ccc', true: '#4682B4' }}
          />
        </View>
      ))}
    </View>
  );
}

export default function NotificationPreferences() {
  const router = useRouter();
  const [saving, setSaving] = useState(false);
  const { settings, loading: featureLoading, updateSettings } = useFeatureData();
  const loading = featureLoading;

  const updateCategoryPreference = async (
    category: keyof AppSettings['notificationCategories'],
    value: boolean
  ) => {
    const currentCategories = settings.notificationCategories;
    const nextCategories = {
      ...currentCategories,
      [category]: value,
    } as AppSettings['notificationCategories'];

    try {
      await updateSettings({ notificationCategories: nextCategories });
    } catch (error) {
      console.error('Error updating preference:', error);
      Alert.alert('Error', 'Failed to update preference');
    }
  };

  const toggleQuietHours = async (enabled: boolean) => {
    const quietHours = settings.quietHours;

    try {
      await updateSettings({ quietHours: {
        enabled,
        start: quietHours.start,
        end: quietHours.end,
      } });
    } catch (error) {
      console.error('Error updating quiet hours:', error);
      Alert.alert('Error', 'Failed to update quiet hours');
    }
  };

  const saveAllSettings = async () => {
    try {
      setSaving(true);
      await updateSettings({
        notificationCategories: settings.notificationCategories,
        quietHours: settings.quietHours,
      });
      Alert.alert('Success', 'Preferences saved successfully');
    } catch (error) {
      console.error('Error saving settings:', error);
      Alert.alert('Error', 'Failed to save preferences');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <LinearGradient colors={['#0B1A51', '#1e3a8a']} style={styles.container}>
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="white" />
        </View>
      </LinearGradient>
    );
  }

  return (
    <LinearGradient colors={['#0B1A51', '#1e3a8a']} style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.backButton} onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={24} color="white" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Notification Preferences</Text>
        <View style={{ width: 40 }} />
      </View>

      <View style={styles.content}>
        <ScrollView showsVerticalScrollIndicator={false}>
          <Text style={styles.sectionTitle}>Notification Categories</Text>

          <CategoryPreference title="Order Updates" category="orders" icon="cube-outline" value={settings.notificationCategories.orders} onToggle={(value) => { void updateCategoryPreference('orders', value); }} />
          <CategoryPreference title="Messages" category="messages" icon="chatbubble-outline" value={settings.notificationCategories.messages} onToggle={(value) => { void updateCategoryPreference('messages', value); }} />
          <CategoryPreference title="Promotions & Deals" category="promotions" icon="gift-outline" value={settings.notificationCategories.promotions} onToggle={(value) => { void updateCategoryPreference('promotions', value); }} />
          <CategoryPreference title="System Alerts" category="updates" icon="settings-outline" value={settings.notificationCategories.updates} onToggle={(value) => { void updateCategoryPreference('updates', value); }} />

          <Text style={styles.sectionTitle}>Quiet Hours</Text>
          <View style={styles.quietHoursCard}>
            <View style={styles.quietHoursHeader}>
              <Text style={styles.quietHoursTitle}>Do Not Disturb</Text>
              <Switch
                value={settings.quietHours.enabled}
                onValueChange={toggleQuietHours}
                trackColor={{ false: '#ccc', true: '#4682B4' }}
              />
            </View>
            {settings.quietHours.enabled && (
              <View style={styles.quietHoursTime}>
                <Text style={styles.timeLabel}>
                  {settings.quietHours.start} - {settings.quietHours.end}
                </Text>
                <Text style={styles.timeDescription}>
                  Notifications will be silenced during these hours
                </Text>
              </View>
            )}
          </View>

          <TouchableOpacity
            style={[styles.saveButton, saving && styles.saveButtonDisabled]}
            onPress={saveAllSettings}
            disabled={saving}
          >
            {saving ? (
              <ActivityIndicator color="white" />
            ) : (
              <Text style={styles.saveButtonText}>Save All Preferences</Text>
            )}
          </TouchableOpacity>
        </ScrollView>
      </View>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 16,
    paddingTop: 50,
  },
  backButton: {
    padding: 8,
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: 'white',
  },
  content: {
    flex: 1,
    backgroundColor: 'white',
    borderTopLeftRadius: 35,
    borderTopRightRadius: 35,
    paddingTop: 24,
    paddingHorizontal: 16,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#2c3e50',
    marginTop: 20,
    marginBottom: 12,
  },
  categoryCard: {
    backgroundColor: 'white',
    borderRadius: 15,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#e9ecef',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  categoryHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 12,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#e9ecef',
  },
  categoryTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#2c3e50',
  },
  channelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
  },
  channelLabel: {
    fontSize: 14,
    color: '#7f8c8d',
  },
  quietHoursCard: {
    backgroundColor: 'white',
    borderRadius: 15,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#e9ecef',
  },
  quietHoursHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  quietHoursTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#2c3e50',
  },
  quietHoursTime: {
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#e9ecef',
  },
  timeLabel: {
    fontSize: 16,
    fontWeight: '600',
    color: '#4682B4',
    marginBottom: 4,
  },
  timeDescription: {
    fontSize: 12,
    color: '#7f8c8d',
  },
  saveButton: {
    backgroundColor: '#4682B4',
    paddingVertical: 16,
    borderRadius: 25,
    alignItems: 'center',
    marginTop: 24,
    marginBottom: 32,
  },
  saveButtonDisabled: {
    backgroundColor: '#ccc',
  },
  saveButtonText: {
    color: 'white',
    fontSize: 16,
    fontWeight: '600',
  },
});
