export interface ProfileRow {
  id: string;
  full_name: string | null;
  phone: string | null;
  role: 'consumer' | 'merchant' | 'driver' | null;
  verification_status: 'not_required' | 'pending' | 'approved' | null;
  date_of_birth: string | null;
  gender: string | null;
  avatar_path: string | null;
  social_links: Record<string, { username: string; url: string; connectedAt: string }>;
  created_at: string;
}

export interface ProfileFields {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  dateOfBirth: string;
  gender: string;
}

export function splitFullName(fullName: string | null | undefined): {
  firstName: string;
  lastName: string;
} {
  const parts = (fullName ?? '').trim().split(/\s+/).filter(Boolean);
  return {
    firstName: parts[0] ?? '',
    lastName: parts.slice(1).join(' '),
  };
}

export function joinFullName(firstName: string, lastName: string): string {
  return `${firstName.trim()} ${lastName.trim()}`.trim();
}

export function validateProfileFields(fields: ProfileFields): string | null {
  const fullName = joinFullName(fields.firstName, fields.lastName);
  if (!fields.firstName.trim() || !fields.lastName.trim()) {
    return 'First and last name are required.';
  }
  if (fullName.length > 100) {
    return 'Name must be 100 characters or fewer.';
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(fields.email.trim())) {
    return 'Enter a valid email address.';
  }
  if (!/^\+?[\d\s()-]{7,32}$/.test(fields.phone.trim())) {
    return 'Enter a valid phone number.';
  }
  if (fields.dateOfBirth.trim()) {
    const isoDate = /^\d{4}-\d{2}-\d{2}$/.test(fields.dateOfBirth)
      ? fields.dateOfBirth
      : (() => {
          const match = fields.dateOfBirth.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
          return match ? `${match[3]}-${match[2]}-${match[1]}` : '';
        })();
    const parsedDate = isoDate ? new Date(`${isoDate}T00:00:00.000Z`) : null;
    if (!parsedDate || Number.isNaN(parsedDate.getTime()) || parsedDate.toISOString().slice(0, 10) !== isoDate) {
      return 'Enter a valid date of birth.';
    }
  }
  return null;
}

export function mapProfileRow(
  row: ProfileRow,
  email: string,
  avatarUrl: string | null,
) {
  return {
    id: row.id,
    full_name: row.full_name,
    phone: row.phone,
    role: row.role,
    verification_status: row.verification_status,
    date_of_birth: row.date_of_birth,
    gender: row.gender,
    avatar_path: row.avatar_path,
    avatar_url: avatarUrl,
    social_links: row.social_links ?? {},
    created_at: row.created_at,
    email,
  };
}
