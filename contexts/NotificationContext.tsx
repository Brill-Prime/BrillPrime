import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { Platform } from 'react-native';
import { notificationService, type Notification } from '../services/notificationService';
import { useAuthStatus } from '../features/auth/authStatus';

interface NotificationContextType {
  unreadCount: number;
  latestNotification: Notification | null;
  refreshNotifications: () => Promise<void>;
  markAsRead: (id: string) => Promise<void>;
  markAllAsRead: () => Promise<void>;
  clearLatestNotification: () => void;
}

const NotificationContext = createContext<NotificationContextType | undefined>(undefined);

export const NotificationProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { role, session } = useAuthStatus();
  const userId = session?.user.id ?? null;
  const [unreadCount, setUnreadCount] = useState(0);
  const [latestNotification, setLatestNotification] = useState<Notification | null>(null);

  const refreshNotifications = useCallback(async () => {
    if (!userId) {
      setUnreadCount(0);
      return;
    }

    try {
      const response = await notificationService.getUnreadCount(role ?? 'consumer');
      if (!response.success) {
        throw new Error(response.error || 'Unable to load notifications.');
      }
      setUnreadCount(response.data?.count ?? 0);
    } catch (error) {
      console.error('Unable to refresh notifications:', error);
      setUnreadCount(0);
    }
  }, [role, userId]);

  const markAsRead = useCallback(async (id: string) => {
    try {
      const response = await notificationService.markAsRead(id);
      if (response.success) await refreshNotifications();
    } catch (error) {
      console.error('Unable to mark notification as read:', error);
    }
  }, [refreshNotifications]);

  const markAllAsRead = useCallback(async () => {
    try {
      const response = await notificationService.markAllAsRead();
      if (response.success) await refreshNotifications();
    } catch (error) {
      console.error('Unable to mark notifications as read:', error);
    }
  }, [refreshNotifications]);

  const clearLatestNotification = useCallback(() => {
    setLatestNotification(null);
  }, []);

  useEffect(() => {
    let active = true;
    let clearNotificationTimeout: ReturnType<typeof setTimeout> | null = null;
    const handleFocus = () => {
      if (active) void refreshNotifications();
    };

    if (userId) {
      const subscription = notificationService.subscribeToNotifications(userId, (notification) => {
        if (!active) return;
        setLatestNotification(notification);
        void refreshNotifications();
        if (clearNotificationTimeout) clearTimeout(clearNotificationTimeout);
        clearNotificationTimeout = setTimeout(() => {
          if (active) setLatestNotification(null);
        }, 5000);
      });

      void refreshNotifications();
      const interval = setInterval(() => {
        if (active) void refreshNotifications();
      }, 30000);

      if (Platform.OS === 'web' && typeof window !== 'undefined') {
        window.addEventListener('focus', handleFocus);
      }

      return () => {
        active = false;
        subscription.unsubscribe();
        clearInterval(interval);
        if (clearNotificationTimeout) clearTimeout(clearNotificationTimeout);
        if (Platform.OS === 'web' && typeof window !== 'undefined') {
          window.removeEventListener('focus', handleFocus);
        }
      };
    }

    setUnreadCount(0);
    setLatestNotification(null);
    return () => {
      active = false;
      if (clearNotificationTimeout) clearTimeout(clearNotificationTimeout);
    };
  }, [refreshNotifications, userId]);

  return (
    <NotificationContext.Provider
      value={{
        unreadCount,
        latestNotification,
        refreshNotifications,
        markAsRead,
        markAllAsRead,
        clearLatestNotification,
      }}
    >
      {children}
    </NotificationContext.Provider>
  );
};

export const useNotifications = () => {
  const context = useContext(NotificationContext);
  if (!context) {
    throw new Error('useNotifications must be used within NotificationProvider');
  }
  return context;
};
