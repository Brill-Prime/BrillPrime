jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn().mockResolvedValue(null),
  setItem: jest.fn().mockResolvedValue(undefined),
  removeItem: jest.fn().mockResolvedValue(undefined),
}));

import {
  computeUnreadCount,
  mapSettings,
  realtimeDeleteRequiresRefetch,
} from '../contexts/FeatureDataContext';

describe('feature data mappings', () => {
  it('uses secure defaults for missing settings', () => {
    expect(mapSettings(null)).toMatchObject({
      pushNotifications: true,
      emailNotifications: true,
      smsNotifications: false,
      locationTracking: true,
      autoAcceptOrders: false,
      soundAlerts: true,
      vibration: true,
      darkMode: false,
    });
  });

  it('maps database settings and handles invalid optional JSON safely', () => {
    expect(mapSettings({
      push_notifications: false,
      email_notifications: true,
      sms_notifications: true,
      location_tracking: false,
      auto_accept_orders: true,
      sound_alerts: false,
      vibration: false,
      dark_mode: true,
      notification_categories: null,
      quiet_hours: null,
    })).toMatchObject({
      pushNotifications: false,
      emailNotifications: true,
      smsNotifications: true,
      locationTracking: false,
      autoAcceptOrders: true,
      soundAlerts: false,
      vibration: false,
      darkMode: true,
    });
  });

  it('computes unread count and treats realtime DELETE as a refetch signal', () => {
    expect(computeUnreadCount([{ read: false }, { read: true }, { read: false }])).toBe(2);
    expect(realtimeDeleteRequiresRefetch('DELETE')).toBe(true);
    expect(realtimeDeleteRequiresRefetch('UPDATE')).toBe(false);
  });
});
