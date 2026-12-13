export function isValidKycDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function isAtLeastAge(value: string, minimumAge: number): boolean {
  if (!isValidKycDate(value)) return false;
  const birth = new Date(`${value}T00:00:00Z`);
  const today = new Date();
  let age = today.getUTCFullYear() - birth.getUTCFullYear();
  if (
    today.getUTCMonth() < birth.getUTCMonth()
    || (today.getUTCMonth() === birth.getUTCMonth() && today.getUTCDate() < birth.getUTCDate())
  ) {
    age -= 1;
  }
  return age >= minimumAge;
}

export function validateKycDocument(
  file: { size?: number; type?: string } | null,
): { isValid: boolean; errors: string[] } {
  const errors: string[] = [];
  if (!file) return { isValid: false, errors: ['Please select a file'] };
  if (file.size && file.size > 5 * 1024 * 1024) {
    errors.push('File size must be less than 5MB');
  }
  if (file.type && !['image/jpeg', 'image/jpg', 'image/png', 'application/pdf'].includes(file.type)) {
    errors.push('Only JPEG, PNG, and PDF files are allowed');
  }
  return { isValid: errors.length === 0, errors };
}
