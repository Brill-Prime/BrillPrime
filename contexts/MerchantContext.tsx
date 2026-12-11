import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useAuthStatus } from '../features/auth/authStatus';
import { supabase } from '../lib/supabase';

interface MerchantContextType {
  merchantId: string | null;
  isLoading: boolean;
  setMerchantId: (id: string | null) => Promise<void>;
  loadMerchantId: () => Promise<void>;
}

const MerchantContext = createContext<MerchantContextType | undefined>(undefined);

export const MerchantProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { initialized, profileReady, role, session } = useAuthStatus();
  const [merchantId, setMerchantIdState] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const userId = session?.user.id ?? null;
  const authLoading = !initialized || !profileReady;

  const loadMerchantId = useCallback(async () => {
    if (authLoading) {
      return;
    }

    setIsLoading(true);
    try {
      if (!userId || role !== 'merchant') {
        setMerchantIdState(null);
        await AsyncStorage.multiRemove(['merchantId', 'merchantIdUserId', 'merchantIdUserUid']);
        return;
      }

      const [[, storedId], [, storedUserId]] = await AsyncStorage.multiGet([
        'merchantId',
        'merchantIdUserId',
      ]);

      let normalizedMerchantId = storedUserId === userId ? storedId : null;
      if (!normalizedMerchantId) {
        if (!supabase) throw new Error('Supabase is not configured.');
        const { data, error } = await supabase
          .from('merchants')
          .select('id')
          .eq('user_id', userId)
          .maybeSingle();
        if (error) throw error;
        normalizedMerchantId = data?.id ?? null;
      }

      if (normalizedMerchantId) {
        setMerchantIdState(normalizedMerchantId);
        await AsyncStorage.multiSet([
          ['merchantId', normalizedMerchantId],
          ['merchantIdUserId', userId],
        ]);
        return;
      }

      setMerchantIdState(null);
      await AsyncStorage.multiRemove(['merchantId', 'merchantIdUserId', 'merchantIdUserUid']);
    } catch (error) {
      console.error('Error loading merchant ID:', error);
      setMerchantIdState(null);
    } finally {
      setIsLoading(false);
    }
  }, [authLoading, role, userId]);

  const setMerchantId = useCallback(async (id: string | null) => {
    setMerchantIdState(id);
    if (id && userId) {
      await AsyncStorage.multiSet([
        ['merchantId', id],
        ['merchantIdUserId', userId],
      ]);
    } else {
      await AsyncStorage.multiRemove(['merchantId', 'merchantIdUserId', 'merchantIdUserUid']);
    }
  }, [userId]);

  useEffect(() => {
    void loadMerchantId();
  }, [loadMerchantId]);

  return (
    <MerchantContext.Provider value={{ merchantId, isLoading, setMerchantId, loadMerchantId }}>
      {children}
    </MerchantContext.Provider>
  );
};

export const useMerchant = () => {
  const context = useContext(MerchantContext);
  if (!context) {
    throw new Error('useMerchant must be used within MerchantProvider');
  }
  return context;
};
