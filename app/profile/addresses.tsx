import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Alert,
  Dimensions,
  Modal,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import {
  deleteAddress as deleteSavedAddress,
  getSavedAddresses,
  saveAddress as saveSavedAddress,
  setDefaultAddress as setSavedDefaultAddress,
} from '../../lib/profileData';
import { validateAddressWithGeolocation } from '../../utils/addressValidation';

interface Address {
  id: string;
  label: string;
  address: string;
  isDefault: boolean;
  created: string;
}

export default function AddressesScreen() {
  const router = useRouter();
  const [addresses, setAddresses] = useState<Address[]>([]);
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingAddress, setEditingAddress] = useState<Address | null>(null);
  const [newAddress, setNewAddress] = useState({ label: '', address: '' });
  const [screenDimensions, setScreenDimensions] = useState(Dimensions.get('window'));
  const [addressSuggestions, setAddressSuggestions] = useState<any[]>([]);
  const [isLoadingSuggestions, setIsLoadingSuggestions] = useState(false);

  const loadAddresses = useCallback(async () => {
    try {
      setAddresses(await getSavedAddresses());
    } catch (error) {
      console.error('Error loading saved addresses:', error);
      Alert.alert('Unable to load addresses', 'Please check your connection and try again.');
    }
  }, []);

  useEffect(() => {
    void loadAddresses();
    const subscription = Dimensions.addEventListener('change', ({ window }: { window: typeof screenDimensions }) => {
      setScreenDimensions(window);
    });

    return () => subscription?.remove();
  }, [loadAddresses]);

  const handleAddressSuggestions = async (text: string) => {
    setNewAddress(prev => ({ ...prev, address: text }));

    if (text.length < 3) {
      setAddressSuggestions([]);
      return;
    }

    setIsLoadingSuggestions(true);
    try {
      const { getAddressSuggestions } = await import('../../utils/addressValidation');
      const suggestions = await getAddressSuggestions(text);
      setAddressSuggestions(suggestions);
    } catch (error) {
      console.error('Error fetching suggestions:', error);
    } finally {
      setIsLoadingSuggestions(false);
    }
  };

  const handleSelectSuggestion = async (suggestion: any) => {
    try {
      const { getPlaceDetails } = await import('../../utils/addressValidation');
      const placeDetails = await getPlaceDetails(suggestion.place_id);

      if (placeDetails.isValid && placeDetails.formattedAddress) {
        setNewAddress(prev => ({ ...prev, address: placeDetails.formattedAddress! }));
      }
      setAddressSuggestions([]);
    } catch (error) {
      console.error('Error selecting suggestion:', error);
    }
  };

  const handleAddAddress = async () => {
    if (!newAddress.label.trim() || !newAddress.address.trim()) {
      Alert.alert('Validation Error', 'Please fill in all fields');
      return;
    }

    // Validate address
    try {
      const validation = await validateAddressWithGeolocation(newAddress.address);

      if (!validation.isValid) {
        Alert.alert('Invalid Address', validation.error || 'Please enter a valid address');
        return;
      }
    } catch (error) {
      console.error('Address validation error:', error);
      Alert.alert('Unable to verify address', 'Please check your connection and try again.');
      return;
    }

    // Check for duplicate labels
    if (addresses.some(addr => addr.label.toLowerCase() === newAddress.label.toLowerCase())) {
      Alert.alert('Duplicate Label', 'An address with this label already exists. Please choose a different label.');
      return;
    }

    try {
      await saveSavedAddress({
      label: newAddress.label.trim(),
      address: newAddress.address.trim(),
        isDefault: addresses.length === 0,
      });
      await loadAddresses();
      setNewAddress({ label: '', address: '' });
      setShowAddModal(false);
      Alert.alert('Success', 'Address added successfully');
    } catch (error) {
      console.error('Error saving address:', error);
      Alert.alert('Unable to save address', 'Please check your connection and try again.');
    }
  };

  const handleEditAddress = (address: Address) => {
    setEditingAddress(address);
    setNewAddress({ label: address.label, address: address.address });
    setShowAddModal(true);
  };

  const handleUpdateAddress = async () => {
    if (!editingAddress || !newAddress.label.trim() || !newAddress.address.trim()) {
      Alert.alert('Validation Error', 'Please fill in all fields');
      return;
    }

    // Check for duplicate labels (excluding current address)
    if (addresses.some(addr =>
      addr.id !== editingAddress.id &&
      addr.label.toLowerCase() === newAddress.label.toLowerCase()
    )) {
      Alert.alert('Duplicate Label', 'An address with this label already exists. Please choose a different label.');
      return;
    }

    try {
      await saveSavedAddress({
        id: editingAddress.id,
        label: newAddress.label.trim(),
        address: newAddress.address.trim(),
      });
      await loadAddresses();
      setEditingAddress(null);
      setNewAddress({ label: '', address: '' });
      setShowAddModal(false);
      Alert.alert('Success', 'Address updated successfully');
    } catch (error) {
      console.error('Error updating address:', error);
      Alert.alert('Unable to update address', 'Please check your connection and try again.');
    }
  };

  const handleDeleteAddress = (addressId: string) => {
    Alert.alert(
      'Delete Address',
      'Are you sure you want to delete this address?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => {
            void (async () => {
              try {
                const removedAddress = addresses.find((address) => address.id === addressId);
                const remainingAddresses = addresses.filter((address) => address.id !== addressId);
                if (removedAddress?.isDefault && remainingAddresses.length > 0) {
                  await setSavedDefaultAddress(remainingAddresses[0].id);
                }
                await deleteSavedAddress(addressId);
                await loadAddresses();
              } catch (error) {
                console.error('Error deleting address:', error);
                Alert.alert('Unable to delete address', 'Please check your connection and try again.');
              }
            })();
          }
        }
      ]
    );
  };

  const handleSetDefault = async (addressId: string) => {
    try {
      await setSavedDefaultAddress(addressId);
      await loadAddresses();
    } catch (error) {
      console.error('Error setting default address:', error);
      Alert.alert('Unable to update address', 'Please check your connection and try again.');
    }
  };

  const responsivePadding = Math.max(20, screenDimensions.width * 0.05);

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={[styles.header, { paddingHorizontal: responsivePadding }]}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
          <Ionicons name="chevron-back" size={24} color="#1b1b1b" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Saved Addresses</Text>
        <TouchableOpacity
          style={styles.addButton}
          onPress={() => {
            setEditingAddress(null);
            setNewAddress({ label: '', address: '' });
            setShowAddModal(true);
          }}
        >
          <Ionicons name="add" size={24} color="#2f75c2" />
        </TouchableOpacity>
      </View>

      <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
        <View style={{ paddingHorizontal: responsivePadding }}>
          {addresses.length === 0 ? (
            <View style={styles.emptyState}>
              <Ionicons name="location-outline" size={64} color="#ccc" />
              <Text style={styles.emptyStateTitle}>No saved addresses</Text>
              <Text style={styles.emptyStateText}>Add your frequently used addresses for faster checkout</Text>
            </View>
          ) : (
            addresses.map((address) => (
              <View key={address.id} style={styles.addressCard}>
                <View style={styles.addressHeader}>
                  <View style={styles.addressInfo}>
                    <Text style={styles.addressLabel}>{address.label}</Text>
                    {address.isDefault && (
                      <View style={styles.defaultBadge}>
                        <Text style={styles.defaultText}>Default</Text>
                      </View>
                    )}
                  </View>
                  <View style={styles.addressActions}>
                    <TouchableOpacity
                      style={styles.actionButton}
                      onPress={() => handleEditAddress(address)}
                    >
                      <Ionicons name="create-outline" size={20} color="#2f75c2" />
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.actionButton}
                      onPress={() => handleDeleteAddress(address.id)}
                    >
                      <Ionicons name="trash-outline" size={20} color="#e74c3c" />
                    </TouchableOpacity>
                  </View>
                </View>

                <Text style={styles.addressText}>{address.address}</Text>

                {!address.isDefault && (
                  <TouchableOpacity
                    style={styles.setDefaultButton}
                    onPress={() => handleSetDefault(address.id)}
                  >
                    <Text style={styles.setDefaultText}>Set as Default</Text>
                  </TouchableOpacity>
                )}
              </View>
            ))
          )}
        </View>
      </ScrollView>

      {/* Add/Edit Address Modal */}
      <Modal
        visible={showAddModal}
        animationType="slide"
        presentationStyle="pageSheet"
      >
        <View style={styles.modalContainer}>
          <View style={styles.modalHeader}>
            <TouchableOpacity onPress={() => setShowAddModal(false)}>
              <Text style={styles.cancelText}>Cancel</Text>
            </TouchableOpacity>
            <Text style={styles.modalTitle}>
              {editingAddress ? 'Edit Address' : 'Add Address'}
            </Text>
            <TouchableOpacity
              onPress={editingAddress ? handleUpdateAddress : handleAddAddress}
            >
              <Text style={styles.saveText}>Save</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.modalContent}>
            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>Label</Text>
              <TextInput
                style={styles.textInput}
                value={newAddress.label}
                onChangeText={(text) => setNewAddress(prev => ({ ...prev, label: text }))}
                placeholder="e.g. Home, Office, etc."
                placeholderTextColor="#999"
              />
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>Address</Text>
              <TextInput
                style={styles.textInput}
                value={newAddress.address}
                onChangeText={handleAddressSuggestions}
                placeholder="Start typing your address..."
                placeholderTextColor="#999"
              />
              {isLoadingSuggestions && (
                <Text style={styles.suggestionsLoading}>Loading suggestions...</Text>
              )}
              {addressSuggestions.length > 0 && (
                <View style={styles.suggestionsContainer}>
                  <ScrollView style={styles.suggestionsList} nestedScrollEnabled>
                    {addressSuggestions.map((suggestion, index) => (
                      <TouchableOpacity
                        key={index}
                        style={styles.suggestionItem}
                        onPress={() => handleSelectSuggestion(suggestion)}
                      >
                        <Text style={styles.suggestionMain}>
                          {suggestion.structured_formatting.main_text}
                        </Text>
                        <Text style={styles.suggestionSecondary}>
                          {suggestion.structured_formatting.secondary_text}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </ScrollView>
                </View>
              )}
            </View>
          </View>
        </View>
      </Modal>
    </View>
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
  addButton: {
    padding: 8,
  },
  content: {
    flex: 1,
    paddingTop: 10,
  },
  emptyState: {
    alignItems: 'center',
    paddingVertical: 60,
  },
  emptyStateTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#666',
    marginTop: 15,
    marginBottom: 5,
  },
  emptyStateText: {
    fontSize: 14,
    color: '#999',
    textAlign: 'center',
    paddingHorizontal: 40,
  },
  addressCard: {
    backgroundColor: '#fff',
    borderRadius: 15,
    padding: 20,
    marginBottom: 15,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 3,
    elevation: 2,
  },
  addressHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 10,
  },
  addressInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  addressLabel: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#1b1b1b',
    marginRight: 10,
  },
  defaultBadge: {
    backgroundColor: '#2f75c2',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
  },
  defaultText: {
    fontSize: 12,
    color: '#fff',
    fontWeight: '600',
  },
  addressActions: {
    flexDirection: 'row',
    gap: 10,
  },
  actionButton: {
    padding: 5,
  },
  addressText: {
    fontSize: 14,
    color: '#666',
    lineHeight: 20,
    marginBottom: 10,
  },
  setDefaultButton: {
    alignSelf: 'flex-start',
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 15,
    borderWidth: 1,
    borderColor: '#2f75c2',
  },
  setDefaultText: {
    fontSize: 12,
    color: '#2f75c2',
    fontWeight: '600',
  },
  modalContainer: {
    flex: 1,
    backgroundColor: '#f5f5f5',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 60,
    paddingBottom: 15,
    paddingHorizontal: 20,
    backgroundColor: '#fff',
    borderBottomWidth: 1,
    borderBottomColor: '#e9ecef',
  },
  cancelText: {
    fontSize: 16,
    color: '#666',
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#1b1b1b',
  },
  saveText: {
    fontSize: 16,
    color: '#2f75c2',
    fontWeight: '600',
  },
  modalContent: {
    flex: 1,
    padding: 20,
  },
  inputGroup: {
    marginBottom: 20,
  },
  inputLabel: {
    fontSize: 16,
    fontWeight: '600',
    color: '#1b1b1b',
    marginBottom: 8,
  },
  textInput: {
    backgroundColor: '#fff',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#e9ecef',
    padding: 15,
    fontSize: 16,
    color: '#333',
  },
  textArea: {
    height: 100,
    textAlignVertical: 'top',
  },
  suggestionsLoading: {
    fontSize: 12,
    color: '#999',
    marginTop: 5,
  },
  suggestionsContainer: {
    backgroundColor: '#fff',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#e9ecef',
    marginTop: 5,
    maxHeight: 200,
  },
  suggestionsList: {
    maxHeight: 200,
  },
  suggestionItem: {
    padding: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#f0f0f0',
  },
  suggestionMain: {
    fontSize: 14,
    fontWeight: '600',
    color: '#1b1b1b',
    marginBottom: 2,
  },
  suggestionSecondary: {
    fontSize: 12,
    color: '#666',
  },
});