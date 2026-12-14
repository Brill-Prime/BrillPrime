import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Image,
  Alert,
  ActivityIndicator,
  Platform,
  ViewStyle,
  TextStyle,
  ImageStyle,
} from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAlert } from '../../components/AlertProvider';
import * as ImagePicker from 'expo-image-picker';
import {
  validateCommodityForm,
  COMMODITY_CATEGORIES,
  COMMODITY_UNITS,
} from '../../utils/commodityUtils';
import { commodityService, type CommodityFormData } from '../../services/commodityService';

// Web-only styles for hidden inputs (replaces CSS module)
const webOnlyStyles = Platform.OS === 'web' ? {
  visuallyHidden: {
    position: 'absolute' as const,
    width: '1px',
    height: '1px',
    padding: 0,
    margin: '-1px',
    overflow: 'hidden',
    clip: 'rect(0, 0, 0, 0)',
    whiteSpace: 'nowrap' as const,
    border: 0,
  },
  hiddenFileInput: {
    position: 'absolute' as const,
    width: '1px',
    height: '1px',
    padding: 0,
    margin: '-1px',
    overflow: 'hidden',
    clip: 'rect(0, 0, 0, 0)',
    border: 0,
  },
} : {};

// Define style types for better type checking
interface Styles {
  container: ViewStyle;
  loadingContainer: ViewStyle;
  loadingText: TextStyle;
  header: ViewStyle;
  backButton: ViewStyle;
  backButtonCircle: ViewStyle;
  headerTitle: TextStyle;
  content: ViewStyle;
  formContainer: ViewStyle;
  formIntro: ViewStyle;
  formIntroTitle: TextStyle;
  formIntroText: TextStyle;
  sectionCard: ViewStyle;
  sectionTitle: TextStyle;
  fieldLabel: TextStyle;
  requiredMark: TextStyle;
  fieldHint: TextStyle;
  categoriesContainer: ViewStyle;
  categoryButton: ViewStyle;
  selectedCategoryButton: ViewStyle;
  categoryButtonText: TextStyle;
  selectedCategoryButtonText: TextStyle;
  imagePickerContainer: ViewStyle;
  imagePickerPlaceholder: ViewStyle;
  imagePickerText: TextStyle;
  imagePickerSubtext: TextStyle;
  selectedImage: ImageStyle;
  imageEditOverlay: ViewStyle;
  inputContainer: ViewStyle;
  textInput: TextStyle;
  textAreaInput: TextStyle;
  pickerValue: TextStyle;
  currencyInput: ViewStyle;
  currencySymbol: TextStyle;
  currencyTextInput: TextStyle;
  inputError: TextStyle;
  errorText: TextStyle;
  charCount: TextStyle;
  pickerButton: ViewStyle;
  saveButton: ViewStyle;
  saveButtonDisabled: ViewStyle;
  saveButtonText: TextStyle;
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f8f9fa',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#f8f9fa',
  },
  loadingText: {
    marginTop: 15,
    fontSize: 16,
    color: '#666',
    fontFamily: 'Montserrat-Regular',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingTop: 60,
    paddingBottom: 15,
    backgroundColor: '#fff',
  },
  backButton: {
    marginRight: 15,
  },
  backButtonCircle: {
    width: 24,
    height: 24,
    backgroundColor: '#D9D9D9',
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: '#000',
    fontFamily: 'Montserrat-ExtraBold',
  },
  content: {
    flex: 1,
    paddingTop: 20,
    paddingHorizontal: 16,
  },
  formContainer: {
    paddingBottom: 40,
  },
  formIntro: {
    marginBottom: 16,
  },
  formIntroTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#1F2937',
    fontFamily: 'Montserrat-Medium',
  },
  formIntroText: {
    marginTop: 4,
    fontSize: 13,
    color: '#64748B',
    fontFamily: 'Montserrat-Regular',
  },
  sectionCard: {
    padding: 16,
    marginBottom: 16,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 14,
  },
  sectionTitle: {
    marginBottom: 14,
    fontSize: 15,
    fontWeight: '700',
    color: '#1F2937',
    fontFamily: 'Montserrat-Medium',
  },
  fieldLabel: {
    marginBottom: 7,
    fontSize: 13,
    fontWeight: '600',
    color: '#334155',
    fontFamily: 'Montserrat-Medium',
  },
  requiredMark: {
    color: '#B42318',
  },
  fieldHint: {
    marginTop: 6,
    fontSize: 12,
    lineHeight: 17,
    color: '#64748B',
    fontFamily: 'Montserrat-Regular',
  },
  categoriesContainer: {
    marginBottom: 0,
  },
  categoryButton: {
    paddingHorizontal: 15,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#4682B4',
    marginRight: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  selectedCategoryButton: {
    backgroundColor: '#4682B4',
  },
  categoryButtonText: {
    fontSize: 12,
    color: '#131313',
    fontFamily: 'Montserrat-Regular',
  },
  selectedCategoryButtonText: {
    color: 'white',
  },
  imagePickerContainer: {
    width: 250,
    height: 210,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: '#4682B4',
    borderStyle: 'dashed',
    alignSelf: 'center',
    marginBottom: 0,
    justifyContent: 'center',
    alignItems: 'center',
    position: 'relative',
    overflow: 'hidden',
  },
  imagePickerPlaceholder: {
    alignItems: 'center',
  },
  imagePickerText: {
    fontSize: 16,
    color: '#4682B4',
    marginTop: 10,
    fontFamily: 'Montserrat-Medium',
  },
  imagePickerSubtext: {
    fontSize: 12,
    color: '#999',
    marginTop: 5,
    textAlign: 'center',
    fontFamily: 'Montserrat-Regular',
  },
  selectedImage: {
    width: '100%',
    height: '100%',
  },
  imageEditOverlay: {
    position: 'absolute',
    bottom: 10,
    right: 10,
    backgroundColor: 'rgba(0,0,0,0.5)',
    padding: 5,
    borderRadius: 15,
  },
  pickerButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    height: 48,
    borderColor: '#CBD5E1',
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
    backgroundColor: '#fff',
  },
  inputContainer: {
    marginBottom: 16,
  },
  textInput: {
    height: 48,
    borderColor: '#CBD5E1',
    borderWidth: 1.25,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 16,
    fontFamily: 'Montserrat-Regular',
    color: '#111827',
    backgroundColor: '#fff',
  },
  textAreaInput: {
    height: 112,
    textAlignVertical: 'top',
  },
  pickerValue: {
    flex: 1,
    fontSize: 15,
    color: '#111827',
    fontFamily: 'Montserrat-Regular',
  },
  currencyInput: {
    height: 48,
    flexDirection: 'row',
    alignItems: 'center',
    borderColor: '#CBD5E1',
    borderWidth: 1.25,
    borderRadius: 8,
    paddingLeft: 12,
    backgroundColor: '#fff',
  },
  currencySymbol: {
    marginRight: 8,
    fontSize: 16,
    fontWeight: '600',
    color: '#334155',
  },
  currencyTextInput: {
    flex: 1,
    height: '100%',
    paddingHorizontal: 8,
    fontSize: 16,
    color: '#111827',
    fontFamily: 'Montserrat-Regular',
  },
  inputError: {
    borderColor: '#B42318',
  },
  errorText: {
    fontSize: 12,
    color: '#B42318',
    marginTop: 6,
    marginBottom: 4,
  },
  charCount: {
    fontSize: 12,
    color: '#64748B',
    textAlign: 'right',
    marginTop: 5,
  },
  saveButton: {
    backgroundColor: '#4682B4',
    paddingVertical: 10,
    paddingHorizontal: 20,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
  },
  saveButtonDisabled: {
    backgroundColor: '#999',
  },
  saveButtonText: {
    fontSize: 16,
    color: 'white',
    fontFamily: 'Montserrat-Medium',
  },
} satisfies Styles);


export default function AddCommodityScreen() {
  const router = useRouter();
  const { commodityId } = useLocalSearchParams<{ commodityId?: string }>();
  const { showError, showSuccess } = useAlert();
  const imageInputRef = useRef<HTMLInputElement>(null);
  const [loading, setLoading] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [existingImageUrl, setExistingImageUrl] = useState<string | undefined>();

  const [formData, setFormData] = useState<CommodityFormData>({
    name: '',
    description: '',
    category: 'electronics',
    unit: 'piece',
    price: '',
    availableQuantity: '1',
    minOrderQuantity: '1',
    images: [],
    specifications: {},
    tags: [],
  });

  const [errors, setErrors] = useState({
    name: '',
    description: '',
    price: '',
  });

  const loadCommodityForEdit = useCallback(async () => {
    try {
      setLoading(true);
      if (!commodityId) return;

      const result = await commodityService.getCommodityById(commodityId);

      if (result.success && result.commodity) {
        const commodity = result.commodity;
        setFormData({
          name: commodity.name,
          description: commodity.description,
          category: commodity.category,
          unit: commodity.unit,
          price: commodity.price.toString(),
          availableQuantity: commodity.stock_quantity?.toString() || '1',
          minOrderQuantity: '1',
          images: commodity.image_url ? [commodity.image_url] : [],
          specifications: {},
          tags: [],
        });
        setExistingImageUrl(commodity.image_url);
      } else {
        showError('Error', result.error || 'Failed to load commodity details');
      }
    } catch (error) {
      console.error('Error loading commodity for edit:', error);
      showError('Error', 'Failed to load commodity details');
    } finally {
      setLoading(false);
    }
  }, [commodityId, showError]);

  useEffect(() => {
    if (commodityId) {
      setIsEditing(true);
      loadCommodityForEdit();
    }
  }, [commodityId, loadCommodityForEdit]);


  const validateForm = () => {
    const validation = validateCommodityForm(formData);
    setErrors({
      name: validation.errors.name || '',
      description: validation.errors.description || '',
      price: validation.errors.price || '',
    });
    return validation.isValid;
  };

  const handleSelectImage = async () => {
    if (Platform.OS === 'web') {
      imageInputRef.current?.click();
      return;
    }

    try {
      const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (status !== 'granted') {
        showError('Permission Required', 'Camera roll permissions are required to select images');
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        aspect: [4, 3],
        quality: 0.8,
      });

      if (!result.canceled && result.assets[0]) {
        setFormData({
          ...formData,
          images: [result.assets[0].uri],
          imageMimeType: result.assets[0].mimeType ?? undefined,
        });
      }
    } catch (error) {
      console.error('Error selecting image:', error);
      showError('Error', 'Failed to select image');
    }
  };

  const handleTakePhoto = async () => {
    if (Platform.OS === 'web') {
      showError('Not Available', 'Camera is not available on web. Please select an image instead.');
      return;
    }

    try {
      const { status } = await ImagePicker.requestCameraPermissionsAsync();
      if (status !== 'granted') {
        showError('Permission Required', 'Camera permissions are required to take photos');
        return;
      }

      const result = await ImagePicker.launchCameraAsync({
        allowsEditing: true,
        aspect: [4, 3],
        quality: 0.8,
      });

      if (!result.canceled && result.assets[0]) {
        setFormData({
          ...formData,
          images: [result.assets[0].uri],
          imageMimeType: result.assets[0].mimeType ?? undefined,
        });
      }
    } catch (error) {
      console.error('Error taking photo:', error);
      showError('Error', 'Failed to take photo');
    }
  };

  const handleWebImageChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    if (file.size > 5 * 1024 * 1024) {
      showError('File Too Large', 'Image must be less than 5MB');
      return;
    }

    if (!file.type.startsWith('image/')) {
      showError('Invalid File', 'Please select an image file');
      return;
    }

    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result === 'string') {
        setFormData({
          ...formData,
          images: [reader.result],
          imageMimeType: file.type || undefined,
        });
      }
    };
    reader.readAsDataURL(file);
  };

  const showImageOptions = () => {
    if (Platform.OS === 'web') {
      handleSelectImage();
    } else {
      Alert.alert(
        'Select Image',
        'Choose how you want to add an image',
        [
          { text: 'Camera', onPress: handleTakePhoto },
          { text: 'Gallery', onPress: handleSelectImage },
          { text: 'Cancel', style: 'cancel' },
        ]
      );
    }
  };

  const handleSave = async () => {
    if (!validateForm()) {
      showError('Validation Error', 'Please fix the errors and try again');
      return;
    }

    try {
      setLoading(true);

      let result;
      if (isEditing && commodityId) {
        result = await commodityService.updateCommodity(commodityId, formData, existingImageUrl);

        if (result.success) {
          showSuccess('Success', 'Commodity updated successfully');
        } else {
          showError('Error', result.error || 'Failed to update commodity');
          return;
        }
      } else {
        result = await commodityService.createCommodity(formData);

        if (result.success) {
          showSuccess('Success', 'Commodity added successfully');

          // Reset form for new entry
          setFormData({
            name: '',
            description: '',
            category: 'electronics',
            unit: 'piece',
            price: '',
            availableQuantity: '1',
            minOrderQuantity: '1',
            images: [],
            specifications: {},
            tags: [],
          });
        } else {
          showError('Error', result.error || 'Failed to add commodity');
          return;
        }
      }

      // Navigate back after a short delay
      setTimeout(() => {
        router.back();
      }, 1500);
    } catch (error) {
      console.error('Error saving commodity:', error);
      showError('Error', 'Failed to save commodity. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleGoBack = () => {
    router.back();
  };


  if (loading && isEditing) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#4682B4" />
        <Text style={styles.loadingText}>Loading commodity details...</Text>
      </View>
    );
  }

  const mainImage = formData.images.length > 0 ? formData.images[0] : '';

  return (
    <View style={styles.container}>
      {Platform.OS === 'web' && (
        <>
          <label 
            htmlFor="commodity-image-upload" 
            style={webOnlyStyles.visuallyHidden}
          >
            Upload commodity image
          </label>
          <input
            id="commodity-image-upload"
            ref={imageInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
            style={webOnlyStyles.hiddenFileInput}
            onChange={handleWebImageChange}
            aria-label="Select an image for the commodity"
            title="Select an image file"
          />
        </>
      )}

      <View style={styles.header}>
        <TouchableOpacity onPress={handleGoBack} style={styles.backButton}>
          <View style={styles.backButtonCircle}>
            <Ionicons name="chevron-back" size={24} color="#1C1B1F" />
          </View>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>
          {isEditing ? 'Edit Commodity' : 'Add New Commodity'}
        </Text>
      </View>

      <ScrollView style={styles.content}>
        <View style={styles.formContainer}>
          <View style={styles.formIntro}>
            <Text style={styles.formIntroTitle}>Product details</Text>
            <Text style={styles.formIntroText}>
              Enter the information customers will see in your catalog.
            </Text>
          </View>

          <View style={styles.sectionCard}>
            <Text style={styles.sectionTitle}>Category</Text>
            <View style={styles.categoriesContainer}>
              <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                {COMMODITY_CATEGORIES.map((category) => (
                  <TouchableOpacity
                    key={category.value}
                    style={[
                      styles.categoryButton,
                      formData.category === category.value && styles.selectedCategoryButton,
                    ]}
                    onPress={() => setFormData({ ...formData, category: category.value })}
                  >
                    <Text
                      style={[
                        styles.categoryButtonText,
                        formData.category === category.value && styles.selectedCategoryButtonText,
                      ]}
                    >
                      {category.label}
                    </Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            </View>
          </View>

          <View style={styles.sectionCard}>
            <Text style={styles.sectionTitle}>Product image</Text>
            <Text style={styles.fieldHint}>Optional. Use a clear photo of the product.</Text>
            <TouchableOpacity style={styles.imagePickerContainer} onPress={showImageOptions}>
              {mainImage ? (
                <Image
                  source={{ uri: mainImage }}
                  style={styles.selectedImage}
                  resizeMode="cover"
                />
              ) : (
                <View style={styles.imagePickerPlaceholder}>
                  <Ionicons name="camera" size={40} color="#4682B4" />
                  <Text style={styles.imagePickerText}>Add Image</Text>
                  <Text style={styles.imagePickerSubtext}>
                    {Platform.OS === 'web' ? 'Tap to select image' : 'Tap to select from gallery or take photo'}
                  </Text>
                </View>
              )}
              {mainImage && (
                <View style={styles.imageEditOverlay}>
                  <Ionicons name="camera" size={20} color="white" />
                </View>
              )}
            </TouchableOpacity>
          </View>

          <View style={styles.sectionCard}>
            <Text style={styles.sectionTitle}>Basic information</Text>
            <View style={styles.inputContainer}>
              <Text style={styles.fieldLabel}>
                Product name <Text style={styles.requiredMark}>*</Text>
              </Text>
              <TextInput
                style={[
                  styles.textInput,
                  errors.name ? styles.inputError : null,
                ]}
                placeholder="e.g. Long-grain rice"
                accessibilityLabel="Product name"
                value={formData.name}
                onChangeText={(text) => {
                  setFormData({ ...formData, name: text });
                  setErrors({ ...errors, name: '' });
                }}
                placeholderTextColor="#94A3B8"
                maxLength={50}
              />
              {errors.name && <Text style={styles.errorText}>{errors.name}</Text>}
            </View>

            <View style={styles.inputContainer}>
              <Text style={styles.fieldLabel}>Description</Text>
              <TextInput
                style={[
                  styles.textInput,
                  styles.textAreaInput,
                  errors.description ? styles.inputError : null,
                ]}
                placeholder="Describe the product, quality, or key details"
                accessibilityLabel="Product description"
                value={formData.description}
                onChangeText={(text) => {
                  setFormData({ ...formData, description: text });
                  setErrors({ ...errors, description: '' });
                }}
                placeholderTextColor="#94A3B8"
                multiline
                numberOfLines={3}
                maxLength={200}
              />
              {errors.description && <Text style={styles.errorText}>{errors.description}</Text>}
              <Text style={styles.charCount}>{formData.description.length}/200</Text>
            </View>

            <View style={styles.inputContainer}>
              <Text style={styles.fieldLabel}>Unit used for quantity</Text>
              <TouchableOpacity
                style={styles.pickerButton}
                accessibilityRole="button"
                accessibilityLabel={`Unit: ${COMMODITY_UNITS.find(u => u.value === formData.unit)?.label || formData.unit}`}
                onPress={() => {
                  Alert.alert(
                    'Select Unit',
                    'Choose the basic unit for this item',
                    COMMODITY_UNITS.map(unit => ({
                      text: unit.label,
                      onPress: () => setFormData({ ...formData, unit: unit.value }),
                    }))
                  );
                }}
              >
                <Text style={styles.pickerValue}>
                  {COMMODITY_UNITS.find(u => u.value === formData.unit)?.label || formData.unit}
                </Text>
                <Ionicons name="chevron-down" size={20} color="#4682B4" />
              </TouchableOpacity>
              <Text style={styles.fieldHint}>This unit applies to the available and minimum quantities.</Text>
            </View>
          </View>

          <View style={styles.sectionCard}>
            <Text style={styles.sectionTitle}>Price and quantities</Text>
            <View style={styles.inputContainer}>
              <Text style={styles.fieldLabel}>
                Price per {formData.unit} <Text style={styles.requiredMark}>*</Text>
              </Text>
              <View style={[styles.currencyInput, errors.price ? styles.inputError : null]}>
                <Text style={styles.currencySymbol}>₦</Text>
                <TextInput
                  style={styles.currencyTextInput}
                  placeholder="e.g. 1,500"
                  accessibilityLabel={`Price per ${formData.unit} in naira`}
                  value={formData.price}
                  onChangeText={(text) => {
                    const numericValue = text.replace(/[^0-9.]/g, '');
                    setFormData({ ...formData, price: numericValue });
                    setErrors({ ...errors, price: '' });
                  }}
                  placeholderTextColor="#94A3B8"
                  keyboardType="numeric"
                />
              </View>
              {errors.price && <Text style={styles.errorText}>{errors.price}</Text>}
            </View>

            <View style={styles.inputContainer}>
              <Text style={styles.fieldLabel}>Available quantity ({formData.unit})</Text>
              <TextInput
                style={styles.textInput}
                placeholder="e.g. 25"
                accessibilityLabel={`Available quantity in ${formData.unit}`}
                value={formData.availableQuantity}
                onChangeText={(text) => {
                  const numericValue = text.replace(/[^0-9]/g, '');
                  setFormData({ ...formData, availableQuantity: numericValue });
                }}
                placeholderTextColor="#94A3B8"
                keyboardType="numeric"
              />
              <Text style={styles.fieldHint}>How many units are currently in stock?</Text>
            </View>

            <View style={[styles.inputContainer, { marginBottom: 0 }]}>
              <Text style={styles.fieldLabel}>Minimum order quantity ({formData.unit})</Text>
              <TextInput
                style={styles.textInput}
                placeholder="e.g. 1"
                accessibilityLabel={`Minimum order quantity in ${formData.unit}`}
                value={formData.minOrderQuantity}
                onChangeText={(text) => {
                  const numericValue = text.replace(/[^0-9]/g, '');
                  setFormData({ ...formData, minOrderQuantity: numericValue });
                }}
                placeholderTextColor="#94A3B8"
                keyboardType="numeric"
              />
              <Text style={styles.fieldHint}>Smallest quantity a customer can order.</Text>
            </View>
          </View>

          <TouchableOpacity
            style={[
              styles.saveButton, 
              loading ? styles.saveButtonDisabled : null
            ]} 
            onPress={handleSave}
            disabled={loading}
          >
            {loading ? (
              <ActivityIndicator size="small" color="white" />
            ) : (
              <Text style={styles.saveButtonText}>
                {isEditing ? 'Update Commodity' : 'Save Commodity'}
              </Text>
            )}
          </TouchableOpacity>
        </View>
      </ScrollView>
    </View>
  );
}

