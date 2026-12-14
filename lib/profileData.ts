import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

import { supabase } from './supabase';
import { joinFullName, mapProfileRow } from './profileMapping';
import type { ProfileFields, ProfileRow } from './profileMapping';

export {
  splitFullName,
  validateProfileFields,
} from './profileMapping';

export interface SavedAddress {
  id: string;
  label: string;
  address: string;
  isDefault: boolean;
  created: string;
}

export interface PaymentMethodRow {
  id: string;
  type: 'CARD' | 'BANK_TRANSFER';
  brand: string | null;
  last4: string | null;
  is_default: boolean;
}

function getClient() {
  if (!supabase) {
    throw new Error('Supabase is not configured.');
  }
  return supabase;
}

async function getCurrentUser() {
  const { data, error } = await getClient().auth.getSession();
  if (error) throw error;
  if (!data.session?.user) throw new Error('Authentication is required.');
  return data.session.user;
}

export async function getAvatarUrl(path: string | null): Promise<string | null> {
  if (!path) return null;
  const { data, error } = await getClient()
    .storage
    .from('profile-avatars')
    .createSignedUrl(path, 60 * 60);
  if (error) throw error;
  return data.signedUrl;
}

export async function getCurrentProfile() {
  const user = await getCurrentUser();
  const { data, error } = await getClient()
    .from('profiles')
    .select('id, full_name, phone, role, verification_status, date_of_birth, gender, avatar_path, social_links, created_at')
    .eq('id', user.id)
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new Error('Profile is unavailable.');

  const avatarUrl = await getAvatarUrl(data.avatar_path);
  return {
    row: data as ProfileRow,
    view: mapProfileRow(data as ProfileRow, user.email ?? '', avatarUrl),
    user,
  };
}

export async function updateCurrentProfile(
  values: Pick<ProfileFields, 'firstName' | 'lastName' | 'phone' | 'dateOfBirth' | 'gender'> & {
    avatarPath: string | null;
    email: string;
  },
): Promise<void> {
  const user = await getCurrentUser();
  const email = values.email.trim();
  if (email && email.toLowerCase() !== (user.email ?? '').toLowerCase()) {
    const { error: emailError } = await getClient().auth.updateUser({ email });
    if (emailError) throw emailError;
  }

  const dateOfBirth = values.dateOfBirth.trim()
    ? /^\d{2}\/\d{2}\/\d{4}$/.test(values.dateOfBirth)
      ? `${values.dateOfBirth.slice(6)}-${values.dateOfBirth.slice(3, 5)}-${values.dateOfBirth.slice(0, 2)}`
      : values.dateOfBirth
    : null;
  const { error } = await getClient()
    .from('profiles')
    .update({
      full_name: joinFullName(values.firstName, values.lastName),
      phone: values.phone.trim(),
      date_of_birth: dateOfBirth,
      gender: values.gender || null,
      avatar_path: values.avatarPath,
    })
    .eq('id', user.id);
  if (error) throw error;
}

export async function getCurrentMerchantProfile() {
  const user = await getCurrentUser();
  const { data, error } = await getClient()
    .from('merchants')
    .select('name, business_type, phone, address, operating_hours')
    .eq('user_id', user.id)
    .maybeSingle();
  if (error) throw error;
  return data;
}

export async function updateCurrentMerchantProfile(values: {
  businessName: string;
  category: string;
  phone: string;
  address: string;
  operatingHours: Record<string, string>;
}): Promise<void> {
  const user = await getCurrentUser();
  const { data, error } = await getClient()
    .from('merchants')
    .update({
      name: values.businessName.trim(),
      business_type: values.category.trim() || null,
      phone: values.phone.trim() || null,
      address: values.address.trim() || null,
      operating_hours: values.operatingHours,
    })
    .eq('user_id', user.id)
    .select('id')
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new Error('Merchant profile is unavailable.');
}

export async function uploadCurrentAvatar(uri: string): Promise<string> {
  const user = await getCurrentUser();
  const image = await ImageManipulator.manipulate(uri, {
    maxWidth: 1024,
    maxHeight: 1024,
  }).renderAsync();
  const compressedImage = await image.saveAsync({
    compress: 0.7,
    format: SaveFormat.JPEG,
  });
  const response = await fetch(compressedImage.uri);
  const blob = await response.blob();
  if (blob.size === 0) {
    throw new Error('Unable to read the selected profile image.');
  }
  if (blob.size > 5 * 1024 * 1024) {
    throw new Error('Choose an image smaller than 5 MB.');
  }
  const path = `${user.id}/${Date.now()}-${Math.random().toString(36).slice(2)}.jpg`;
  const normalizedBlob = new Blob([blob], { type: 'image/jpeg' });
  const { error } = await getClient()
    .storage
    .from('profile-avatars')
    .upload(path, normalizedBlob, { contentType: 'image/jpeg', upsert: false });
  if (error) throw error;
  return path;
}

export async function removeAvatar(path: string): Promise<void> {
  const user = await getCurrentUser();
  if (!path.startsWith(`${user.id}/`)) throw new Error('Invalid profile image path.');
  const { error } = await getClient().storage.from('profile-avatars').remove([path]);
  if (error) throw error;
}

export async function getSavedAddresses(): Promise<SavedAddress[]> {
  const user = await getCurrentUser();
  const { data, error } = await getClient()
    .from('saved_addresses')
    .select('id, label, address, is_default, created_at')
    .eq('user_id', user.id)
    .order('created_at', { ascending: true });
  if (error) throw error;
  return (data ?? []).map((row) => ({
    id: row.id,
    label: row.label,
    address: row.address,
    isDefault: row.is_default,
    created: row.created_at,
  }));
}

export async function saveAddress(address: {
  id?: string;
  label: string;
  address: string;
  isDefault?: boolean;
}): Promise<void> {
  const user = await getCurrentUser();
  const values = {
    label: address.label.trim(),
    address: address.address.trim(),
    ...(address.isDefault === undefined ? {} : { is_default: address.isDefault }),
  };
  const query = address.id
    ? getClient().from('saved_addresses').update(values).eq('id', address.id).eq('user_id', user.id)
    : getClient().from('saved_addresses').insert({ ...values, user_id: user.id });
  const { error } = await query;
  if (error) throw error;
}

export async function deleteAddress(id: string): Promise<void> {
  const user = await getCurrentUser();
  const { error } = await getClient()
    .from('saved_addresses')
    .delete()
    .eq('id', id)
    .eq('user_id', user.id);
  if (error) throw error;
}

export async function setDefaultAddress(id: string): Promise<void> {
  const user = await getCurrentUser();
  const client = getClient();
  const { error: clearError } = await client
    .from('saved_addresses')
    .update({ is_default: false })
    .eq('user_id', user.id);
  if (clearError) throw clearError;
  const { data, error } = await client
    .from('saved_addresses')
    .update({ is_default: true })
    .eq('id', id)
    .eq('user_id', user.id)
    .select('id')
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new Error('Address is unavailable.');
}

export async function getPrivacySettings() {
  const user = await getCurrentUser();
  const { data, error } = await getClient()
    .from('profile_privacy_settings')
    .select('*')
    .eq('user_id', user.id)
    .maybeSingle();
  if (error) throw error;
  return data;
}

export async function updatePrivacySettings(
  values: Record<string, boolean>,
): Promise<void> {
  const user = await getCurrentUser();
  const { error } = await getClient()
    .from('profile_privacy_settings')
    .upsert({ user_id: user.id, ...values }, { onConflict: 'user_id' });
  if (error) throw error;
}

export async function submitDataRequest(
  kind: 'data_export_requests' | 'data_deletion_requests',
): Promise<void> {
  const user = await getCurrentUser();
  const { error } = await getClient()
    .from(kind)
    .insert({ user_id: user.id });
  if (error) throw error;
}

export async function getPaymentMethods(): Promise<PaymentMethodRow[]> {
  const user = await getCurrentUser();
  const { data, error } = await getClient()
    .from('payment_methods')
    .select('id, type, brand, last4, is_default')
    .eq('user_id', user.id)
    .order('created_at', { ascending: true });
  if (error) throw error;
  return (data ?? []) as PaymentMethodRow[];
}

export async function setDefaultPaymentMethod(id: string): Promise<void> {
  const user = await getCurrentUser();
  const client = getClient();
  const { error: clearError } = await client
    .from('payment_methods')
    .update({ is_default: false })
    .eq('user_id', user.id);
  if (clearError) throw clearError;
  const { data, error } = await client
    .from('payment_methods')
    .update({ is_default: true })
    .eq('id', id)
    .eq('user_id', user.id)
    .select('id')
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new Error('Payment method is unavailable.');
}

export async function removePaymentMethod(id: string): Promise<void> {
  const user = await getCurrentUser();
  const { error } = await getClient()
    .from('payment_methods')
    .delete()
    .eq('id', id)
    .eq('user_id', user.id);
  if (error) throw error;
}

export async function updateSocialLinks(
  links: ProfileRow['social_links'],
): Promise<void> {
  const user = await getCurrentUser();
  const { error } = await getClient()
    .from('profiles')
    .update({ social_links: links })
    .eq('id', user.id);
  if (error) throw error;
}
