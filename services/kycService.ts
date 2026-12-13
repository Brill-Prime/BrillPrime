import { supabase } from '../lib/supabase';

export interface KYCDocument {
  id: string;
  type: 'identity' | 'address' | 'business' | 'driver_license' | 'vehicle_registration';
  documentNumber?: string;
  frontImage: string;
  backImage?: string;
  status: 'pending' | 'approved' | 'rejected' | 'expired';
  uploadDate: string;
  verificationDate?: string;
  rejectionReason?: string;
  expiryDate?: string;
}

export interface KYCProfile {
  id: string;
  userId: string;
  verificationLevel: 'unverified' | 'basic' | 'advanced' | 'premium';
  overallStatus: 'incomplete' | 'pending' | 'verified' | 'rejected';
  documents: KYCDocument[];
  personalInfo: {
    firstName: string;
    lastName: string;
    dateOfBirth?: string;
    nationality?: string;
    occupation?: string;
    address?: {
      street: string;
      city: string;
      state: string;
      country: string;
      postalCode: string;
    };
  };
  businessInfo?: {
    businessName: string;
    businessType: string;
    registrationNumber: string;
    taxId: string;
    businessAddress: {
      street: string;
      city: string;
      state: string;
      country: string;
      postalCode: string;
    };
  };
  driverInfo?: {
    licenseNumber: string;
    licenseExpiry: string;
    vehicleInfo: {
      make: string;
      model: string;
      year: string;
      plateNumber: string;
      registrationNumber: string;
    };
  };
  submissionDate?: string;
  lastUpdated: string;
  rejectionReason?: string;
}

export interface DocumentUploadRequest {
  type: KYCDocument['type'];
  documentNumber?: string;
  frontImage: string;
  backImage?: string;
  expiryDate?: string;
}

export interface PersonalInfoRequest {
  firstName: string;
  lastName: string;
  dateOfBirth: string;
  nationality: string;
  occupation?: string;
  address: {
    street: string;
    city: string;
    state: string;
    country: string;
    postalCode: string;
  };
}

export interface BusinessInfoRequest {
  businessName: string;
  businessType: string;
  registrationNumber: string;
  taxId: string;
  businessAddress: {
    street: string;
    city: string;
    state: string;
    country: string;
    postalCode: string;
  };
}

export interface DriverInfoRequest {
  licenseNumber: string;
  licenseExpiry: string;
  vehicleInfo: {
    make: string;
    model: string;
    year: string;
    plateNumber: string;
    registrationNumber: string;
  };
}

export interface ApiResponse<T = unknown> {
  success: boolean;
  data?: T;
  error?: string;
}

function publicError(error: { message?: string } | null): string {
  if (!error) return 'Unable to update verification data.';
  return 'Unable to update verification data.';
}

class KYCService {
  private async getSessionAndSubmission() {
    if (!supabase) throw new Error('Supabase is not configured');
    const { data, error } = await supabase.auth.getSession();
    if (error || !data.session) throw new Error('Authentication required');

    const userId = data.session.user.id;
    const { data: profile, error: profileError } = await supabase
      .from('profiles')
      .select('role, verification_status')
      .eq('id', userId)
      .maybeSingle();
    if (profileError || !profile) throw new Error('Unable to load verification profile');
    if (profile.role !== 'merchant' && profile.role !== 'driver') {
      throw new Error('Only merchants and drivers can use verification');
    }

    const { data: submission, error: submissionError } = await supabase
      .from('kyc_submissions')
      .select('*')
      .eq('user_id', userId)
      .in('status', ['draft', 'rejected', 'submitted', 'under_review', 'approved'])
      .maybeSingle();
    if (submissionError) throw new Error('Unable to load verification submission');
    return { userId, profile, submission };
  }

  private async ensureDraftSubmission(): Promise<{ id: string; role: 'merchant' | 'driver'; status: string }> {
    const { userId, profile, submission } = await this.getSessionAndSubmission();
    if (submission && submission.status !== 'draft' && submission.status !== 'rejected') {
      throw new Error('Verification details are locked while under review');
    }
    if (submission) {
      if (submission.status === 'rejected') {
        const { data, error } = await supabase!
          .from('kyc_submissions')
          .update({ status: 'draft', rejection_reason: null })
          .eq('id', submission.id)
          .eq('user_id', userId)
          .select('id, role, status')
          .maybeSingle();
        if (error || !data) throw new Error('Unable to resume verification');
        return data as { id: string; role: 'merchant' | 'driver'; status: string };
      }
      return submission as { id: string; role: 'merchant' | 'driver'; status: string };
    }

    const role = profile.role as 'merchant' | 'driver';
    const { data, error } = await supabase!
      .from('kyc_submissions')
      .insert({ user_id: userId, role, status: 'draft' })
      .select('id, role, status')
      .maybeSingle();
    if (error || !data) throw new Error('Unable to create verification submission');
    return data as { id: string; role: 'merchant' | 'driver'; status: string };
  }

  async getKYCProfile(): Promise<ApiResponse<KYCProfile>> {
    try {
      const { userId, profile, submission } = await this.getSessionAndSubmission();
      if (!submission) {
        return {
          success: true,
          data: {
            id: '',
            userId,
            verificationLevel: 'unverified',
            overallStatus: 'incomplete',
            documents: [],
            personalInfo: { firstName: '', lastName: '' },
            lastUpdated: new Date().toISOString(),
          },
        };
      }

      const { data: documents, error: documentError } = await supabase!
        .from('kyc_documents')
        .select('id, document_type, document_number, expiry_date, front_storage_path, back_storage_path, created_at')
        .eq('submission_id', submission.id)
        .eq('user_id', userId);
      if (documentError) throw new Error('Unable to load verification documents');

      const mappedDocuments: KYCDocument[] = await Promise.all(
        (documents ?? []).map(async (document) => {
          const frontUrl = await supabase!.storage
            .from('kyc-documents')
            .createSignedUrl(document.front_storage_path, 300);
          const backUrl = document.back_storage_path
            ? await supabase!.storage
                .from('kyc-documents')
                .createSignedUrl(document.back_storage_path, 300)
            : null;
          return {
            id: document.id,
            type: document.document_type,
            documentNumber: document.document_number ?? undefined,
            frontImage: frontUrl.data?.signedUrl ?? '',
            backImage: backUrl?.data?.signedUrl ?? undefined,
            status: submission.status === 'rejected' ? 'rejected' : submission.status === 'approved' ? 'approved' : 'pending',
            uploadDate: document.created_at,
            expiryDate: document.expiry_date ?? undefined,
            rejectionReason: submission.rejection_reason ?? undefined,
          };
        }),
      );

      const overallStatus =
        submission.status === 'approved' || profile.verification_status === 'approved'
          ? 'verified'
          : submission.status === 'rejected'
            ? 'rejected'
            : submission.status === 'draft'
              ? 'incomplete'
              : 'pending';

      const result: KYCProfile = {
        id: submission.id,
        userId,
        verificationLevel: overallStatus === 'verified' ? 'basic' : 'unverified',
        overallStatus,
        documents: mappedDocuments,
        personalInfo: {
          firstName: submission.first_name ?? '',
          lastName: submission.last_name ?? '',
          dateOfBirth: submission.date_of_birth ?? undefined,
          nationality: submission.nationality ?? undefined,
          occupation: submission.occupation ?? undefined,
          address: {
            street: submission.address_street ?? '',
            city: submission.address_city ?? '',
            state: submission.address_state ?? '',
            country: submission.address_country ?? '',
            postalCode: submission.address_postal_code ?? '',
          },
        },
        submissionDate: submission.submitted_at ?? undefined,
        lastUpdated: submission.updated_at,
        rejectionReason: submission.rejection_reason ?? undefined,
      };

      if (submission.role === 'merchant') {
        result.businessInfo = {
          businessName: submission.business_name ?? '',
          businessType: submission.business_type ?? '',
          registrationNumber: submission.registration_number ?? '',
          taxId: submission.tax_id ?? '',
          businessAddress: {
            street: submission.business_address_street ?? '',
            city: submission.business_address_city ?? '',
            state: submission.business_address_state ?? '',
            country: submission.business_address_country ?? '',
            postalCode: submission.business_address_postal_code ?? '',
          },
        };
      }
      if (submission.role === 'driver') {
        result.driverInfo = {
          licenseNumber: submission.license_number ?? '',
          licenseExpiry: submission.license_expiry ?? '',
          vehicleInfo: {
            make: submission.vehicle_make ?? '',
            model: submission.vehicle_model ?? '',
            year: submission.vehicle_year?.toString() ?? '',
            plateNumber: submission.vehicle_plate_number ?? '',
            registrationNumber: submission.vehicle_registration_number ?? '',
          },
        };
      }
      return { success: true, data: result };
    } catch (error) {
      return { success: false, error: error instanceof Error ? error.message : 'Unable to load verification data' };
    }
  }

  private validatePersonalInfo(data: PersonalInfoRequest): { isValid: boolean; error?: string } {
    if (!data.firstName.trim() || data.firstName.length > 80) return { isValid: false, error: 'Enter a valid first name.' };
    if (!data.lastName.trim() || data.lastName.length > 80) return { isValid: false, error: 'Enter a valid last name.' };
    if (!/^\d{4}-\d{2}-\d{2}$/.test(data.dateOfBirth)) return { isValid: false, error: 'Enter date of birth in YYYY-MM-DD format.' };
    if (!data.address.street.trim() || data.address.street.length > 300) return { isValid: false, error: 'Enter a valid street address.' };
    if (!data.address.city.trim() || data.address.city.length > 100) return { isValid: false, error: 'City is required.' };
    if (!data.address.state.trim() || data.address.state.length > 100) return { isValid: false, error: 'State is required.' };
    const birth = new Date(`${data.dateOfBirth}T00:00:00Z`);
    if (Number.isNaN(birth.getTime())) return { isValid: false, error: 'Enter a valid date of birth.' };
    const today = new Date();
    let age = today.getUTCFullYear() - birth.getUTCFullYear();
    if (today.getUTCMonth() < birth.getUTCMonth() || (today.getUTCMonth() === birth.getUTCMonth() && today.getUTCDate() < birth.getUTCDate())) age -= 1;
    if (age < 18) return { isValid: false, error: 'You must be at least 18 years old.' };
    return { isValid: true };
  }

  async updatePersonalInfo(data: PersonalInfoRequest): Promise<ApiResponse<{ message: string }>> {
    const validation = this.validatePersonalInfo(data);
    if (!validation.isValid) return { success: false, error: validation.error };
    try {
      const submission = await this.ensureDraftSubmission();
      const { error } = await supabase!.from('kyc_submissions').update({
        first_name: data.firstName.trim(),
        last_name: data.lastName.trim(),
        date_of_birth: data.dateOfBirth,
        nationality: data.nationality.trim(),
        occupation: data.occupation?.trim() || null,
        address_street: data.address.street.trim(),
        address_city: data.address.city.trim(),
        address_state: data.address.state.trim(),
        address_country: data.address.country.trim(),
        address_postal_code: data.address.postalCode.trim(),
      }).eq('id', submission.id);
      if (error) return { success: false, error: publicError(error) };
      return { success: true, data: { message: 'Personal information saved.' } };
    } catch (error) {
      return { success: false, error: error instanceof Error ? error.message : 'Unable to save personal information.' };
    }
  }

  async updateBusinessInfo(data: BusinessInfoRequest): Promise<ApiResponse<{ message: string }>> {
    if (!data.businessName.trim() || !data.businessType.trim() || data.registrationNumber.length < 5 || !data.taxId.trim()) {
      return { success: false, error: 'Enter valid business information.' };
    }
    try {
      const submission = await this.ensureDraftSubmission();
      if (submission.role !== 'merchant') return { success: false, error: 'Business details are only for merchant accounts.' };
      const { error } = await supabase!.from('kyc_submissions').update({
        business_name: data.businessName.trim(),
        business_type: data.businessType.trim(),
        registration_number: data.registrationNumber.trim(),
        tax_id: data.taxId.trim(),
        business_address_street: data.businessAddress.street.trim(),
        business_address_city: data.businessAddress.city.trim(),
        business_address_state: data.businessAddress.state.trim(),
        business_address_country: data.businessAddress.country.trim(),
        business_address_postal_code: data.businessAddress.postalCode.trim(),
      }).eq('id', submission.id);
      if (error) return { success: false, error: publicError(error) };
      return { success: true, data: { message: 'Business information saved.' } };
    } catch (error) {
      return { success: false, error: error instanceof Error ? error.message : 'Unable to save business information.' };
    }
  }

  async updateDriverInfo(data: DriverInfoRequest): Promise<ApiResponse<{ message: string }>> {
    const year = Number(data.vehicleInfo.year);
    if (!data.licenseNumber.trim() || !/^\d{4}-\d{2}-\d{2}$/.test(data.licenseExpiry)) {
      return { success: false, error: 'Enter valid licence information.' };
    }
    if (new Date(`${data.licenseExpiry}T00:00:00Z`) <= new Date()) return { success: false, error: 'Licence has expired.' };
    if (!data.vehicleInfo.make.trim() || !data.vehicleInfo.model.trim() || !data.vehicleInfo.plateNumber.trim() || !data.vehicleInfo.registrationNumber.trim()) {
      return { success: false, error: 'Enter valid vehicle information.' };
    }
    if (!Number.isInteger(year) || year < 1900 || year > new Date().getUTCFullYear() + 1) return { success: false, error: 'Enter a valid vehicle year.' };
    try {
      const submission = await this.ensureDraftSubmission();
      if (submission.role !== 'driver') return { success: false, error: 'Driver details are only for driver accounts.' };
      const { error } = await supabase!.from('kyc_submissions').update({
        license_number: data.licenseNumber.trim(),
        license_expiry: data.licenseExpiry,
        vehicle_make: data.vehicleInfo.make.trim(),
        vehicle_model: data.vehicleInfo.model.trim(),
        vehicle_year: year,
        vehicle_plate_number: data.vehicleInfo.plateNumber.trim(),
        vehicle_registration_number: data.vehicleInfo.registrationNumber.trim(),
      }).eq('id', submission.id);
      if (error) return { success: false, error: publicError(error) };
      return { success: true, data: { message: 'Driver information saved.' } };
    } catch (error) {
      return { success: false, error: error instanceof Error ? error.message : 'Unable to save driver information.' };
    }
  }

  async uploadDocument(data: DocumentUploadRequest): Promise<ApiResponse<KYCDocument>> {
    try {
      const client = supabase;
      if (!client) throw new Error('Supabase is not configured');
      const submission = await this.ensureDraftSubmission();
      const { userId } = await this.getSessionAndSubmission();
      const { data: existingDocument } = await client
        .from('kyc_documents')
        .select('front_storage_path, back_storage_path')
        .eq('submission_id', submission.id)
        .eq('document_type', data.type)
        .maybeSingle();
      if (existingDocument) {
        const existingPaths = [
          existingDocument.front_storage_path,
          existingDocument.back_storage_path,
        ].filter((path): path is string => typeof path === 'string');
        if (existingPaths.length) {
          await client.storage.from('kyc-documents').remove(existingPaths);
        }
      }

      const uploadImage = async (uri: string, side: 'front' | 'back') => {
        const response = await fetch(uri);
        if (!response.ok) throw new Error('Unable to read the selected document');
        const blob = await response.blob();
        if (!blob.size || blob.size > 5 * 1024 * 1024) throw new Error('Document must be smaller than 5 MB');
        const extension = /\.pdf(?:$|[?#])/i.test(uri)
          ? 'pdf'
          : /\.png(?:$|[?#])/i.test(uri)
            ? 'png'
            : 'jpg';
        const mimeType = blob.type && ['image/jpeg', 'image/png', 'application/pdf'].includes(blob.type)
          ? blob.type
          : (extension === 'pdf' ? 'application/pdf' : extension === 'png' ? 'image/png' : 'image/jpeg');
        if (!['image/jpeg', 'image/png', 'application/pdf'].includes(mimeType)) throw new Error('Only JPEG, PNG, and PDF files are allowed');
        const path = `${userId}/${submission.id}/${data.type}-${side}.${extension}`;
        const { data: signed, error: signedError } = await client.storage
          .from('kyc-documents')
          .createSignedUploadUrl(path);
        if (signedError || !signed) throw new Error('Unable to prepare document upload');
        const { error } = await client.storage
          .from('kyc-documents')
          .uploadToSignedUrl(path, signed.token, blob, { contentType: mimeType });
        if (error) throw new Error('Unable to upload the document');
        return { path, mimeType, size: blob.size };
      };

      const front = await uploadImage(data.frontImage, 'front');
      const back = data.backImage ? await uploadImage(data.backImage, 'back') : null;
      const row = {
        submission_id: submission.id,
        user_id: userId,
        document_type: data.type,
        document_number: data.documentNumber?.trim() || null,
        expiry_date: data.expiryDate || null,
        front_storage_path: front.path,
        back_storage_path: back?.path ?? null,
        front_mime_type: front.mimeType,
        back_mime_type: back?.mimeType ?? null,
        front_file_size: front.size,
        back_file_size: back?.size ?? null,
      };
      const { data: document, error } = await client
        .from('kyc_documents')
        .upsert(row, { onConflict: 'submission_id,document_type' })
        .select('id, document_type, document_number, expiry_date, front_storage_path, back_storage_path, created_at')
        .maybeSingle();
      if (error || !document) throw new Error('Unable to save document details');

      return {
        success: true,
        data: {
          id: document.id,
          type: document.document_type,
          documentNumber: document.document_number ?? undefined,
          frontImage: document.front_storage_path,
          backImage: document.back_storage_path ?? undefined,
          status: 'pending',
          uploadDate: document.created_at,
          expiryDate: document.expiry_date ?? undefined,
        },
      };
    } catch (error) {
      return { success: false, error: error instanceof Error ? error.message : 'Unable to upload document' };
    }
  }

  async getVerificationRequirements(role: 'consumer' | 'merchant' | 'driver'): Promise<ApiResponse<{ required: string[]; optional: string[]; description: Record<string, string> }>> {
    if (role === 'consumer') return { success: true, data: { required: [], optional: [], description: {} } };
    const merchant = role === 'merchant';
    return {
      success: true,
      data: {
        required: merchant
          ? ['identity', 'address', 'business']
          : ['identity', 'address', 'driver_license', 'vehicle_registration'],
        optional: [],
        description: merchant
          ? {
              identity: 'Government-issued ID of business owner',
              address: 'Proof of business address',
              business: 'Business registration certificate and tax identification',
            }
          : {
              identity: 'Government-issued ID',
              address: 'Proof of residential address',
              driver_license: 'Valid driver licence',
              vehicle_registration: 'Vehicle registration and insurance documents',
            },
      },
    };
  }

  async submitForVerification(): Promise<ApiResponse<{ message: string; status?: string }>> {
    try {
      if (!supabase) throw new Error('Supabase is not configured');
      const { data, error } = await supabase.functions.invoke('submit-kyc', { body: {} });
      if (error) throw new Error('Unable to submit verification');
      if (data?.error) throw new Error(data.error);
      return { success: true, data: { message: 'Your documents have been submitted for verification', status: data?.status } };
    } catch (error) {
      return { success: false, error: error instanceof Error ? error.message : 'Unable to submit verification' };
    }
  }

  async checkVerificationStatus(): Promise<ApiResponse<{ status: KYCProfile['overallStatus']; level: KYCProfile['verificationLevel']; completionPercentage: number; nextSteps: string[] }>> {
    const profileResponse = await this.getKYCProfile();
    if (!profileResponse.success || !profileResponse.data) return { success: false, error: profileResponse.error };
    const profile = profileResponse.data;
    const nextSteps: string[] = [];
    if (!profile.personalInfo.firstName) nextSteps.push('Complete personal information');
    for (const document of profile.documents) {
      if (document.status === 'rejected') nextSteps.push('Replace rejected documents');
    }
    const completed = profile.documents.length;
    const total = profile.personalInfo ? 1 : 0;
    return {
      success: true,
      data: {
        status: profile.overallStatus,
        level: profile.verificationLevel,
        completionPercentage: profile.overallStatus === 'incomplete' ? Math.min(100, (completed + (profile.personalInfo.firstName ? 1 : 0)) * 20) : 100,
        nextSteps,
      },
    };
  }

  validateDocument(file: { size?: number; type?: string } | null, _type: KYCDocument['type']): { isValid: boolean; errors: string[] } {
    const errors: string[] = [];
    if (!file) return { isValid: false, errors: ['Please select a file'] };
    if (file.size && file.size > 5 * 1024 * 1024) errors.push('File size must be less than 5MB');
    if (file.type && !['image/jpeg', 'image/jpg', 'image/png', 'application/pdf'].includes(file.type)) errors.push('Only JPEG, PNG, and PDF files are allowed');
    return { isValid: errors.length === 0, errors };
  }
}

export const kycService = new KYCService();
