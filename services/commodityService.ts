import type { SupabaseClient } from '@supabase/supabase-js';
import { supabase as baseSupabase } from '../lib/supabase';
import type { CommodityFormData } from '../utils/commodityUtils';

const supabase = baseSupabase as SupabaseClient;

const COMMODITY_UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type SupportedImageMimeType =
  | 'image/jpeg'
  | 'image/png'
  | 'image/webp'
  | 'image/heic'
  | 'image/heif';

const IMAGE_MIME_BY_EXTENSION: Record<string, SupportedImageMimeType> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  heic: 'image/heic',
  heif: 'image/heif',
};

const IMAGE_EXTENSION_BY_MIME: Record<SupportedImageMimeType, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/heic': 'heic',
  'image/heif': 'heif',
};

const SUPPORTED_IMAGE_MIME_TYPES = new Map<string, SupportedImageMimeType>([
  ['image/jpeg', 'image/jpeg'],
  ['image/jpg', 'image/jpeg'],
  ['image/pjpeg', 'image/jpeg'],
  ['image/png', 'image/png'],
  ['image/x-png', 'image/png'],
  ['image/webp', 'image/webp'],
  ['image/heic', 'image/heic'],
  ['image/heif', 'image/heif'],
]);

function resolveImageMimeType(
  imageUri: string,
  assetMimeType: string | undefined,
  responseMimeType: string | null,
  blobMimeType: string,
): SupportedImageMimeType | null {
  const dataUriMimeType = imageUri.match(/^data:([^;,]+)/i)?.[1];
  const uriPath = imageUri.split(/[?#]/, 1)[0].toLowerCase();
  const extension = uriPath.match(/\.([a-z0-9]+)$/)?.[1];
  const extensionMimeType = extension ? IMAGE_MIME_BY_EXTENSION[extension] : undefined;

  for (const candidate of [
    assetMimeType,
    dataUriMimeType,
    responseMimeType,
    extensionMimeType,
    blobMimeType,
  ]) {
    if (!candidate) continue;
    const mimeType = candidate.split(';', 1)[0].trim().toLowerCase();
    const supportedMimeType = SUPPORTED_IMAGE_MIME_TYPES.get(mimeType);
    if (supportedMimeType) return supportedMimeType;
    if (mimeType.startsWith('image/')) return null;
  }

  return null;
}

function getStorageUploadErrorMessage(message: string): string {
  if (message.toLowerCase().includes('row-level security policy')) {
    return 'Storage denied this image upload. The signed-in account must have an active merchant profile and approved verification. If it is already approved, sign out and back in to refresh the session.';
  }

  return message;
}

export const isValidCommodityId = (id: string): boolean =>
  COMMODITY_UUID_PATTERN.test(id);

export interface Commodity {
  id: string;
  merchant_id: string;
  name: string;
  description: string;
  category: string;
  unit: string;
  price: number;
  stock_quantity: number;
  image_url?: string;
  rating?: number;
  review_count?: number;
  is_available: boolean;
  created_at?: string;
  updated_at?: string;
  merchant?: {
    id: string;
    name: string;
    user_id: string;
    address?: string;
    rating?: number;
    review_count?: number;
  };
}

export type { CommodityFormData };

class CommodityService {
  private readonly STORAGE_BUCKET = 'product-images';

  /**
   * Upload image to Supabase Storage
   * @param imageUri - Local image URI or base64 data
   * @param commodityId - Unique commodity identifier
   * @returns Public URL of uploaded image
   */
  async uploadImage(
    imageUri: string,
    commodityId: string,
    assetMimeType?: string,
  ): Promise<{ success: boolean; url?: string; error?: string }> {
    try {
      const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
      if (sessionError) return { success: false, error: sessionError.message };

      const userId = sessionData.session?.user.id;
      if (!userId) return { success: false, error: 'User not authenticated.' };

      const response = await fetch(imageUri);
      const blob = await response.blob();
      const contentType = resolveImageMimeType(
        imageUri,
        assetMimeType,
        response.headers.get('content-type'),
        blob.type,
      );
      if (!contentType) {
        return {
          success: false,
          error: 'Unsupported image format. Select a JPEG, PNG, WebP, or HEIC image.',
        };
      }
      const normalizedBlob = new Blob([blob], { type: contentType });

      // Generate unique filename
      const timestamp = Date.now();
      const fileName = `${commodityId}_${timestamp}.${IMAGE_EXTENSION_BY_MIME[contentType]}`;
      const filePath = `${userId}/commodities/${fileName}`;

      // Upload to Supabase Storage
      const { error } = await supabase.storage
        .from(this.STORAGE_BUCKET)
        .upload(filePath, normalizedBlob, {
          contentType,
          upsert: false,
        });

      if (error) {
        console.error('Storage upload error:', error);
        return { success: false, error: getStorageUploadErrorMessage(error.message) };
      }

      // Get public URL
      const { data: urlData } = supabase.storage
        .from(this.STORAGE_BUCKET)
        .getPublicUrl(filePath);

      return { success: true, url: urlData.publicUrl };
    } catch (error) {
      console.error('Error uploading image:', error);
      return { success: false, error: String(error) };
    }
  }

  /**
   * Delete image from Supabase Storage
   * @param imageUrl - Public URL of the image
   */
  async deleteImage(imageUrl: string): Promise<boolean> {
    try {
      const objectUrlPrefix = `/storage/v1/object/public/${this.STORAGE_BUCKET}/`;
      const prefixIndex = imageUrl.indexOf(objectUrlPrefix);
      if (prefixIndex < 0) {
        throw new Error('Image URL does not belong to the product image bucket.');
      }

      const encodedPath = imageUrl.slice(prefixIndex + objectUrlPrefix.length).split('?')[0];
      if (!encodedPath) throw new Error('Image URL does not include an object path.');
      const filePath = decodeURIComponent(encodedPath);

      const { error } = await supabase.storage
        .from(this.STORAGE_BUCKET)
        .remove([filePath]);

      if (error) {
        console.error('Storage delete error:', error);
        return false;
      }

      return true;
    } catch (error) {
      console.error('Error deleting image:', error);
      return false;
    }
  }

  /**
   * Get merchant ID for the current user
   */
  async getMerchantId(): Promise<{ success: boolean; merchantId?: string; error?: string }> {
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const userId = sessionData.session?.user.id;
      if (!userId) {
        return { success: false, error: 'User not authenticated' };
      }

      const { data: merchant, error } = await supabase
        .from('merchants')
        .select('id')
        .eq('user_id', userId)
        .single();

      if (error) {
        console.error('Error fetching merchant:', error);
        return { success: false, error: error.message };
      }

      if (!merchant) {
        return { success: false, error: 'Merchant profile not found. Please complete merchant registration.' };
      }

      return { success: true, merchantId: merchant.id };
    } catch (error) {
      console.error('Error getting merchant ID:', error);
      return { success: false, error: String(error) };
    }
  }

  /**
   * Create a new commodity
   */
  async createCommodity(formData: CommodityFormData): Promise<{ success: boolean; commodity?: Commodity; error?: string }> {
    try {
      // Get merchant ID
      const merchantResult = await this.getMerchantId();
      if (!merchantResult.success || !merchantResult.merchantId) {
        return { success: false, error: merchantResult.error || 'Failed to get merchant ID' };
      }

      const commodityId = `commodity_${Date.now()}`;
      let imageUrl: string | undefined;

      // Upload image if provided
      if (formData.images.length > 0) {
        const uploadResult = await this.uploadImage(
          formData.images[0],
          commodityId,
          formData.imageMimeType,
        );
        if (!uploadResult.success || !uploadResult.url) {
          return {
            success: false,
            error: uploadResult.error || 'Product image upload failed.',
          };
        }
        imageUrl = uploadResult.url;
      }

      // Create commodity in database
      const { data, error } = await supabase
        .from('products')
        .insert({
          merchant_id: merchantResult.merchantId,
          name: formData.name.trim(),
          description: formData.description.trim(),
          category: formData.category,
          unit: formData.unit,
          price: parseFloat(formData.price),
          stock_quantity: parseInt(formData.availableQuantity) || 0,
          image_url: imageUrl,
          is_available: true,
        })
        .select()
        .single();

      if (error) {
        console.error('Database insert error:', error);
        if (imageUrl && !(await this.deleteImage(imageUrl))) {
          console.warn('Unable to clean up uploaded product image after product creation failed.');
        }
        return { success: false, error: error.message };
      }

      return { success: true, commodity: data as Commodity };
    } catch (error) {
      console.error('Error creating commodity:', error);
      return { success: false, error: String(error) };
    }
  }

  /**
   * Update an existing commodity
   */
  async updateCommodity(
    commodityId: string,
    formData: CommodityFormData,
    oldImageUrl?: string
  ): Promise<{ success: boolean; commodity?: Commodity; error?: string }> {
    try {
      let imageUrl = oldImageUrl;
      let newImageUrl: string | undefined;

      // If new image provided, upload it first before deleting the old one
      if (formData.images.length > 0 && formData.images[0] !== oldImageUrl) {
        // Upload new image first
        const uploadResult = await this.uploadImage(
          formData.images[0],
          commodityId,
          formData.imageMimeType,
        );
        
        if (uploadResult.success && uploadResult.url) {
          newImageUrl = uploadResult.url;
          imageUrl = newImageUrl;
        } else {
          // If upload fails, keep the old image and show warning
          console.warn('New image upload failed, keeping existing image:', uploadResult.error);
        }
      }

      // Update commodity in database
      const { data, error } = await supabase
        .from('products')
        .update({
          name: formData.name.trim(),
          description: formData.description.trim(),
          category: formData.category,
          unit: formData.unit,
          price: parseFloat(formData.price),
          stock_quantity: parseInt(formData.availableQuantity) || 0,
          image_url: imageUrl,
        })
        .eq('id', commodityId)
        .select()
        .single();

      if (error) {
        console.error('Database update error:', error);
        // If database update failed and we uploaded a new image, clean it up
        if (newImageUrl) {
          await this.deleteImage(newImageUrl);
        }
        return { success: false, error: error.message };
      }

      // Only delete old image after successful database update
      if (newImageUrl && oldImageUrl && oldImageUrl !== newImageUrl) {
        await this.deleteImage(oldImageUrl);
      }

      return { success: true, commodity: data as Commodity };
    } catch (error) {
      console.error('Error updating commodity:', error);
      return { success: false, error: String(error) };
    }
  }

  /**
   * Get commodity by ID
   */
  async getCommodityById(commodityId: string): Promise<{ success: boolean; commodity?: Commodity; error?: string }> {
    if (!isValidCommodityId(commodityId)) {
      return { success: false, error: 'A valid commodity ID is required' };
    }

    try {
      const { data, error } = await supabase
        .from('products')
        .select(`
          *,
          merchant:merchants(
            id,
            name,
            user_id,
            address,
            rating,
            review_count
          )
        `)
        .eq('id', commodityId)
        .single();

      if (error) {
        console.error('Database fetch error:', error);
        return { success: false, error: error.message };
      }

      return { success: true, commodity: data as Commodity };
    } catch (error) {
      console.error('Error fetching commodity:', error);
      return { success: false, error: String(error) };
    }
  }

  /**
   * Get all commodities for the current merchant
   */
  async getMerchantCommodities(): Promise<{ success: boolean; commodities?: Commodity[]; error?: string }> {
    try {
      const merchantResult = await this.getMerchantId();
      if (!merchantResult.success || !merchantResult.merchantId) {
        return { success: false, error: merchantResult.error || 'Failed to get merchant ID' };
      }

      const { data, error } = await supabase
        .from('products')
        .select('*')
        .eq('merchant_id', merchantResult.merchantId)
        .order('created_at', { ascending: false });

      if (error) {
        console.error('Database fetch error:', error);
        return { success: false, error: error.message };
      }

      return { success: true, commodities: data as Commodity[] };
    } catch (error) {
      console.error('Error fetching commodities:', error);
      return { success: false, error: String(error) };
    }
  }

  async updateStock(commodityId: string, stockQuantity: number): Promise<{ success: boolean; error?: string }> {
    if (!Number.isInteger(stockQuantity) || stockQuantity < 0) {
      return { success: false, error: 'Stock quantity must be a non-negative whole number' };
    }

    try {
      const merchantResult = await this.getMerchantId();
      if (!merchantResult.success || !merchantResult.merchantId) {
        return { success: false, error: merchantResult.error || 'Failed to get merchant ID' };
      }

      const { data, error } = await supabase
        .from('products')
        .update({ stock_quantity: stockQuantity })
        .eq('id', commodityId)
        .eq('merchant_id', merchantResult.merchantId)
        .select('id')
        .maybeSingle();

      if (error) {
        console.error('Database stock update error:', error);
        return { success: false, error: error.message };
      }
      if (!data) {
        return { success: false, error: 'Product not found for this merchant' };
      }

      return { success: true };
    } catch (error) {
      console.error('Error updating product stock:', error);
      return { success: false, error: String(error) };
    }
  }

  async subscribeToMerchantCommodities(
    merchantId: string,
    callback: () => void
  ): Promise<() => void> {
    const channel = supabase
      .channel(`merchant-inventory:${merchantId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'products', filter: `merchant_id=eq.${merchantId}` },
        callback
      )
      .subscribe((status, error) => {
        if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          console.error('Merchant inventory realtime subscription failed:', error || status);
        }
      });

    return () => {
      void supabase.removeChannel(channel);
    };
  }

  /**
   * Delete commodity
   */
  async deleteCommodity(commodityId: string, imageUrl?: string): Promise<{ success: boolean; error?: string }> {
    try {
      // Delete image if exists
      if (imageUrl) {
        await this.deleteImage(imageUrl);
      }

      // Delete commodity from database
      const { error } = await supabase
        .from('products')
        .delete()
        .eq('id', commodityId);

      if (error) {
        console.error('Database delete error:', error);
        return { success: false, error: error.message };
      }

      return { success: true };
    } catch (error) {
      console.error('Error deleting commodity:', error);
      return { success: false, error: String(error) };
    }
  }

  /**
   * Toggle commodity availability
   */
  async toggleAvailability(commodityId: string, isAvailable: boolean): Promise<{ success: boolean; error?: string }> {
    try {
      const { error } = await supabase
        .from('products')
        .update({ is_available: isAvailable })
        .eq('id', commodityId);

      if (error) {
        console.error('Database update error:', error);
        return { success: false, error: error.message };
      }

      return { success: true };
    } catch (error) {
      console.error('Error toggling availability:', error);
      return { success: false, error: String(error) };
    }
  }
}

export const commodityService = new CommodityService();
